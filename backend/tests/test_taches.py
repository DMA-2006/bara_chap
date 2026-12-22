"""Les tâches planifiées : isolement des erreurs, exclusion mutuelle, suivi et commandes."""

from datetime import timedelta

import pytest
from sqlalchemy import Engine, select, text, update
from sqlalchemy.orm import Session

from app import cli
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.modules.comptes.models import Role, Utilisateur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis import service as devis
from app.modules.devis.models import Devis
from app.modules.devis.schemas import DevisCreation
from app.modules.taches import service
from app.modules.taches.models import ExecutionTache
from app.modules.taches.service import TACHES, Tache
from tests.test_concurrence_prix import Scene

NOMS = [
    "expirer-devis",
    "valider-interventions",
    "envoyer-notifications",
    "relancer-impayes",
    "purger",
    "effacer-trajets",
    "effacer-candidatures",
]


def suivi(engine: Engine, nom: str) -> ExecutionTache:
    with Session(engine) as db:
        return db.get(ExecutionTache, nom)


def un_devis_echu(engine: Engine) -> Scene:
    scene = Scene(engine)
    offre = scene.offres_chiffrees(engine, 1)[0]
    with Session(engine, expire_on_commit=False) as db:
        operateur = db.get(Utilisateur, scene.operateur)
        saisie = DevisCreation(offre_id=offre, prix_client=60_000)
        devis.envoyer(db, scene.demande, saisie, operateur)
        db.execute(update(Devis).values(expire_le=maintenant() - timedelta(hours=1)))
        db.commit()
    return scene


def statut(engine: Engine, scene: Scene) -> Statut:
    with Session(engine) as db:
        return db.get(Demande, scene.demande).statut


# Lots


def test_un_element_en_erreur_ne_bloque_pas_les_autres(db_session) -> None:
    faits = []

    def traiter(element: int) -> int:
        if element == 2:
            raise RuntimeError("dossier abîmé")
        faits.append(element)
        return 1

    bilan = traiter_un_par_un(db_session, [1, 2, 3], traiter)

    assert bilan == Bilan(traites=2, echecs=1)
    assert faits == [1, 3]


# Exécution


def test_les_cinq_taches_existent() -> None:
    assert list(TACHES) == NOMS


def test_la_tache_fait_son_travail_et_le_note(base_reelle: Engine) -> None:
    scene = un_devis_echu(base_reelle)

    bilan = service.executer(base_reelle, TACHES["expirer-devis"])

    assert bilan == Bilan(traites=1)
    assert statut(base_reelle, scene) == Statut.DEVIS_REFUSE
    ligne = suivi(base_reelle, "expirer-devis")
    assert (ligne.traites, ligne.echecs, ligne.erreur) == (1, 0, None)
    assert ligne.debut_le <= ligne.fin_le == ligne.reussie_le


def test_une_passe_execute_tout(base_reelle: Engine) -> None:
    assert service.executer_tout(base_reelle) == {nom: Bilan() for nom in NOMS}
    assert service.executer_tout(base_reelle) == {nom: Bilan() for nom in NOMS}


@pytest.mark.parametrize(
    ("exception", "message"),
    [
        (
            ErreurMetier(503, "courriel_indisponible", "Envoi d'e-mails indisponible"),
            "indisponible",
        ),
        # Le détail d'une erreur imprévue peut contenir des données : il reste hors de la base.
        (RuntimeError("+2250700000000"), "Erreur RuntimeError"),
    ],
)
def test_une_tache_en_panne_est_signalee_sans_arreter_les_autres(
    base_reelle: Engine, monkeypatch, exception, message
) -> None:
    def casser(db: Session) -> Bilan:
        raise exception

    monkeypatch.setitem(TACHES, "expirer-devis", Tache("expirer-devis", "Cassée", casser))

    bilans = service.executer_tout(base_reelle)

    assert bilans["expirer-devis"] == Bilan(echecs=1)
    assert bilans["purger"] == Bilan()
    ligne = suivi(base_reelle, "expirer-devis")
    assert message in ligne.erreur
    assert "+225" not in ligne.erreur
    assert ligne.reussie_le is None


def test_des_elements_en_echec_comptent_comme_une_panne(base_reelle: Engine, monkeypatch) -> None:
    scene = un_devis_echu(base_reelle)

    def abime(db, demande_id):
        raise RuntimeError("dossier abîmé")

    monkeypatch.setattr(devis, "expirer_si_echu", abime)

    assert service.executer(base_reelle, TACHES["expirer-devis"]) == Bilan(echecs=1)

    ligne = suivi(base_reelle, "expirer-devis")
    assert ligne.erreur.startswith("1 élément(s) en échec")
    assert statut(base_reelle, scene) == Statut.DEVIS_ENVOYE


def test_une_tache_ne_tourne_pas_deux_fois_en_meme_temps(base_reelle: Engine) -> None:
    pendant = []

    def longue(db: Session) -> Bilan:
        # Un second planificateur arrive pendant l'exécution.
        pendant.append(service.executer(base_reelle, tache))
        return Bilan(traites=1)

    tache = Tache("purger", "Longue", longue)

    assert service.executer(base_reelle, tache) == Bilan(traites=1)
    assert pendant == [None]
    # Le verrou est rendu : la suivante passe.
    assert service.executer(base_reelle, Tache("purger", "Courte", lambda db: Bilan())) == Bilan()


def test_le_verrou_est_rendu_apres_une_erreur(base_reelle: Engine) -> None:
    def casser(db: Session) -> Bilan:
        db.execute(text("SELECT * FROM table_inconnue"))
        return Bilan()

    service.executer(base_reelle, Tache("purger", "Cassée", casser))

    assert service.executer(base_reelle, TACHES["purger"]) == Bilan()
    assert suivi(base_reelle, "purger").erreur is None


# Suivi par l'administrateur


def lire_les_taches(client, compte) -> list[dict]:
    reponse = client.get("/api/v1/admin/taches", headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def test_des_taches_jamais_executees_sont_en_retard(client, creer_compte) -> None:
    lignes = lire_les_taches(client, creer_compte(Role.ADMIN))

    assert [ligne["nom"] for ligne in lignes] == NOMS
    assert all(ligne["en_retard"] and ligne["reussie_le"] is None for ligne in lignes)


@pytest.mark.parametrize(("minutes", "en_retard"), [(59, False), (61, True)])
def test_retard_apres_une_heure_sans_reussite(
    client, creer_compte, db_session, minutes, en_retard
) -> None:
    instant = maintenant() - timedelta(minutes=minutes)
    db_session.add(
        ExecutionTache(
            nom="purger", debut_le=instant, fin_le=instant, reussie_le=instant, traites=4
        )
    )
    db_session.commit()

    lignes = {ligne["nom"]: ligne for ligne in lire_les_taches(client, creer_compte(Role.ADMIN))}

    assert lignes["purger"]["en_retard"] is en_retard
    assert lignes["purger"]["traites"] == 4


# Commandes


@pytest.fixture
def commande(base_reelle: Engine, monkeypatch):
    """Les commandes visent la base de test, jamais celle de développement."""
    monkeypatch.setattr(cli, "get_engine", lambda: base_reelle)
    return cli.main


def test_commande_dune_tache(commande, base_reelle, capsys) -> None:
    scene = un_devis_echu(base_reelle)

    assert commande(["expirer-devis"]) == 0

    assert "expirer-devis : 1 traité(s), 0 échec(s)" in capsys.readouterr().out
    assert statut(base_reelle, scene) == Statut.DEVIS_REFUSE


def test_commande_de_toutes_les_taches(commande, base_reelle, capsys) -> None:
    assert commande(["taches"]) == 0

    sortie = capsys.readouterr().out
    assert all(nom in sortie for nom in NOMS)
    with Session(base_reelle) as db:
        assert len(db.scalars(select(ExecutionTache)).all()) == len(NOMS)


def test_commande_en_echec(commande, monkeypatch) -> None:
    def casser(db: Session) -> Bilan:
        raise RuntimeError

    monkeypatch.setitem(TACHES, "purger", Tache("purger", "Cassée", casser))

    assert commande(["taches"]) == 1


def test_le_planificateur_recommence_jusqua_ctrl_c(monkeypatch, capsys) -> None:
    passes, attentes = [], []

    def attendre(secondes: float) -> None:
        attentes.append(secondes)
        if len(attentes) == 3:
            raise KeyboardInterrupt

    def passe(engine) -> dict:
        passes.append(engine)
        return {}

    monkeypatch.setattr(cli, "get_engine", lambda: "base")
    monkeypatch.setattr(cli.taches, "executer_tout", passe)
    planifier = cli.planifier
    monkeypatch.setattr(cli, "planifier", lambda minutes: planifier(minutes, attendre))

    assert cli.main(["planifier", "--minutes", "2"]) == 0

    assert (len(passes), attentes) == (3, [120, 120, 120])
    assert "Arrêt." in capsys.readouterr().out


def test_le_planificateur_survit_a_une_base_injoignable(monkeypatch) -> None:
    class Injoignable:
        def connect(self):
            raise ConnectionError("base arrêtée")

    assert service.executer_tout(Injoignable()) == {nom: Bilan(echecs=1) for nom in NOMS}


def test_intervalle_invalide() -> None:
    with pytest.raises(SystemExit):
        cli.main(["planifier", "--minutes", "0"])
