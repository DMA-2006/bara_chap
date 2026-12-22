"""Données sensibles des réparateurs : trace des consultations, effacement après abandon."""

# Les fixtures importées de test_candidature se redéclarent en paramètres.
# ruff: noqa: F401, F811

from datetime import timedelta

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import DBAPIError

from app.core.horloge import maintenant
from app.modules.comptes.models import Role
from app.modules.reparateurs import donnees
from app.modules.reparateurs.models import ConsultationDonnees, PreuveMetier, Reparateur
from tests.test_candidature import Candidat, Examen, admin, candidat, examen


def fichiers(stockage) -> int:
    return sum(1 for chemin in stockage.racine.rglob("*") if chemin.is_file())


def vieillir(db, jours: int) -> None:
    """Recule le dernier geste : le test n'attend pas un mois."""
    db.execute(update(Reparateur).values(derniere_action_le=maintenant() - timedelta(days=jours)))
    db.commit()


def purger(db, stockage) -> int:
    bilan = donnees.effacer_les_candidatures_abandonnees(db, stockage)
    assert bilan.echecs == 0
    return bilan.traites


def fiche(db, candidat: Candidat) -> Reparateur:
    db.expire_all()
    return db.scalars(select(Reparateur).where(Reparateur.inscrit_le.is_not(None))).one()


# Journal des consultations


def consultations(client, compte, **filtres) -> list[dict]:
    reponse = client.get("/api/v1/admin/consultations", params=filtres, headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def test_chaque_ouverture_dune_donnee_sensible_est_notee(client, admin, candidat, examen) -> None:
    candidat.complet()
    preuve = examen.dossier()["preuves"][0]["id"]
    client.get(f"{examen.base}/piece-identite", headers=admin.headers)
    client.get(f"{examen.base}/preuves/{preuve}", headers=admin.headers)

    lignes = consultations(client, admin, reparateur_id=candidat.id)

    assert [ligne["objet"] for ligne in lignes] == ["preuve", "piece_identite", "dossier"]
    assert {ligne["auteur_id"] for ligne in lignes} == {str(admin.utilisateur.id)}
    assert lignes[0]["preuve_id"] == preuve
    assert lignes[0]["auteur_nom"] == admin.utilisateur.nom
    # Le nom du réparateur dont on a ouvert les données, pour le lire sans cliquer.
    assert lignes[0]["reparateur_nom"]
    assert lignes[0]["reparateur_nom"] != admin.utilisateur.nom


def test_ni_les_refus_ni_le_candidat_ne_remplissent_le_journal(
    client, admin, creer_compte, candidat, examen
) -> None:
    operateur = creer_compte(Role.OPERATEUR)
    candidat.dossier()
    client.get(f"{examen.base}/dossier", headers=operateur.headers)  # 403
    client.get(f"{examen.base}/piece-identite", headers=admin.headers)  # 404 : pas de pièce

    assert consultations(client, admin) == []


@pytest.mark.parametrize(
    "ordre",
    [
        "UPDATE consultation_donnees SET objet = 'preuve'",
        "DELETE FROM consultation_donnees",
        "TRUNCATE consultation_donnees",
    ],
)
def test_le_journal_ne_se_modifie_pas(db_session, candidat, examen, ordre: str) -> None:
    examen.dossier()
    assert db_session.scalars(select(ConsultationDonnees)).all()

    with pytest.raises(DBAPIError, match="ni modifiée ni supprimée"):
        db_session.execute(text(ordre))


# Conservation


@pytest.mark.parametrize("refus", [False, True], ids=["abandonnee", "refusee"])
def test_une_inscription_sans_suite_perd_ses_documents(
    db_session, stockage, candidat, examen, refus: bool
) -> None:
    candidat.complet()
    if refus:
        candidat.envoyer()
        examen.refuser()
    vieillir(db_session, 31)

    assert purger(db_session, stockage) == 1

    assert fichiers(stockage) == 0
    assert db_session.scalars(select(PreuveMetier)).all() == []
    reste = fiche(db_session, candidat)
    assert (reste.photo_cle, reste.piece_identite_cle, reste.reference_nom) == (None, None, None)
    assert reste.reference_telephone is None
    # Rien de plus à faire au passage suivant.
    assert purger(db_session, stockage) == 0
    # Le compte reste : le candidat voit ce qu'il doit renvoyer.
    assert candidat.dossier()["manques"] == [
        "photo du visage",
        "pièce d'identité",
        "preuve du métier",
        "référence",
    ]


def test_avant_le_delai_rien_ne_bouge(db_session, stockage, candidat) -> None:
    candidat.complet()
    vieillir(db_session, 29)

    assert purger(db_session, stockage) == 0
    assert fichiers(stockage) == 3


def test_le_delai_est_reglable(client, admin, db_session, stockage, candidat) -> None:
    candidat.complet()
    vieillir(db_session, 8)
    client.put(
        "/api/v1/admin/parametres/conservation_candidature_jours",
        json={"valeur": 7},
        headers=admin.headers,
    )

    assert purger(db_session, stockage) == 1


def test_un_geste_du_candidat_repousse_leffacement(db_session, stockage, candidat) -> None:
    candidat.complet()
    vieillir(db_session, 31)
    candidat.modifier(communes=["marcory"])

    assert purger(db_session, stockage) == 0


def test_le_delai_repart_au_refus(db_session, stockage, candidat, examen) -> None:
    candidat.complet()
    candidat.envoyer()
    vieillir(db_session, 31)
    examen.refuser()

    assert purger(db_session, stockage) == 0


def test_un_dossier_en_examen_ou_admis_est_garde(db_session, stockage, candidat, examen) -> None:
    candidat.complet()
    candidat.envoyer()
    vieillir(db_session, 400)
    assert purger(db_session, stockage) == 0

    examen.verifier_les_papiers()
    examen.valider()
    vieillir(db_session, 400)
    assert purger(db_session, stockage) == 0
    assert fichiers(stockage) == 3


def test_les_fiches_creees_par_ladmin_sont_gardees(db_session, stockage, creer_compte) -> None:
    compte = creer_compte(Role.REPARATEUR)
    fiche_admin = db_session.get(Reparateur, compte.utilisateur.id)
    fiche_admin.reference_nom = "Ancienne référence"
    fiche_admin.derniere_action_le = maintenant() - timedelta(days=400)
    db_session.commit()

    assert purger(db_session, stockage) == 0
