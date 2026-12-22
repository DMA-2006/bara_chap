"""Le rôle PostgreSQL limité de production : tout le parcours fonctionne avec lui, et
rien de plus ne lui est permis.
"""

import uuid
from collections.abc import Iterator
from datetime import timedelta

import pytest
from sqlalchemy import Engine, create_engine, func, select, text
from sqlalchemy.exc import ProgrammingError
from sqlalchemy.orm import Session

from app.core import role_application
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.auth import service as auth
from app.modules.factures import relances
from app.modules.factures.models import Facture, RelanceFacture
from app.modules.offres.models import offre_piece
from app.modules.opportunites import service as opportunites
from app.modules.taches import service as taches
from tests.terrain import DossierTerrain

ROLE = "barachap_app_test"
SECRET = "un-mot-de-passe-d'essai-long"


def _retirer_le_role(proprietaire: Engine) -> None:
    with proprietaire.begin() as connexion:
        if connexion.scalar(text("SELECT 1 FROM pg_roles WHERE rolname = :n"), {"n": ROLE}):
            connexion.execute(text(f"DROP OWNED BY {ROLE}"))
            connexion.execute(text(f"DROP ROLE {ROLE}"))


@pytest.fixture
def limite(base_reelle: Engine) -> Iterator[Engine]:
    """Une connexion avec le rôle de l'application."""
    _retirer_le_role(base_reelle)
    role_application.preparer(base_reelle, ROLE, SECRET)
    engine = create_engine(base_reelle.url.set(username=ROLE, password=SECRET))
    yield engine
    engine.dispose()
    _retirer_le_role(base_reelle)


@pytest.fixture
def db_session(limite: Engine) -> Iterator[Session]:
    """Remplace la session habituelle : toute l'API passe par le rôle limité."""
    with Session(limite, expire_on_commit=False) as session:
        yield session


class CourrielEnPanne:
    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        raise ConnectionError


def test_tout_le_parcours_avec_le_role_limite(
    terrain: DossierTerrain, db_session: Session, limite: Engine, courriel
) -> None:
    d = terrain
    # Une consultation modifiée retire un fichier partagé.
    d.prendre_en_charge()
    piece = d.ajouter_photo()
    assert d.consulter(d.premier, piece_ids=[piece]).status_code == 201
    assert d.consulter(d.premier, piece_ids=[]).status_code == 200
    assert db_session.scalar(select(func.count()).select_from(offre_piece)) == 0
    offre = d.consulter(d.premier).json()["id"]
    assert d.proposer(d.premier, offre).status_code == 200
    devis = d.envoyer_devis(offre, 60_000).json()
    assert d.repondre(devis["id"], "accepter").status_code == 200
    assert d.payer(24_000).status_code == 201
    d.donner_photo(d.premier)
    d.localiser()
    intervention = d.affecter().json()["id"]
    d.verser("materiaux", 12_000, justificatif_id=d.justificatif(intervention))
    d.photos(intervention, "avant")
    d.agir(intervention, "demarrer")
    d.photos(intervention, "apres")
    d.agir(intervention, "terminer")
    assert d.valider().status_code == 200
    assert d.retenir(1_000).status_code == 201
    assert d.imputer(1_000).status_code == 201
    assert d.facturer().status_code == 201

    # Relance ratée (sa ligne est effacée), puis réussie.
    emise = db_session.scalars(select(Facture)).one().emise_le
    d.regler("heure_ouverture", 0)
    d.regler("heure_fermeture", 24)
    d.regler("jours_ouvres_par_semaine", 7)
    instant = emise + timedelta(days=4)
    assert relances.envoyer_les_relances(db_session, CourrielEnPanne, instant).echecs == 1
    assert relances.envoyer_les_relances(db_session, lambda: courriel, instant).traites == 1
    assert db_session.scalar(select(func.count()).select_from(RelanceFacture)) == 1

    # Paiement, correction, clôture.
    solde = d.payer(36_000, objet="solde").json()["id"]
    assert d.corriger(solde).status_code == 200
    assert d.payer(36_000, objet="solde").status_code == 201
    assert d.demande()["statut"] == "CLOTUREE"
    retour = d.signaler_panne().json()["id"]
    assert d.planifier_retour(retour).status_code == 200
    assert d.cloturer_retour(retour, "realise").status_code == 200
    assert d.http.get("/api/v1/admin/indicateurs", headers=d.admin.headers).status_code == 200

    # Connexion par e-mail, envoi raté compris, et ménage.
    with pytest.raises(ErreurMetier, match="indisponible"):
        auth.demander_code(db_session, CourrielEnPanne(), "essai@exemple.ci")
    reponse = d.http.post("/api/v1/auth/code", json={"email": "essai@exemple.ci"})
    assert reponse.status_code == 202
    db_session.execute(text("UPDATE code_otp SET cree_le = cree_le - interval '3 days'"))
    db_session.commit()
    assert auth.purger(db_session).traites == 1
    assert d.http.post("/api/v1/auth/deconnexion", headers=d.operateur.headers).status_code == 204
    bilans = taches.executer_tout(limite)
    assert len(bilans) == len(taches.TACHES) and not any(bilan.echecs for bilan in bilans.values())


def test_annulation_et_litige_avec_le_role_limite(terrain: DossierTerrain) -> None:
    terrain.affectee()
    assert terrain.contester().status_code == 200
    reponse = terrain.trancher("annuler", montant_retenu_client=0, indemnite_reparateur=2_000)

    assert reponse.status_code == 200, reponse.text
    assert terrain.ajuster(0).status_code == 200


def test_retirer_son_interet_avec_le_role_limite(db_session: Session) -> None:
    # Même sans ligne à effacer, la base vérifie le droit de suppression.
    opportunites.retirer_interet(db_session, uuid.uuid4(), uuid.uuid4())


# Chacun de ces ordres doit être refusé par la base.
INTERDITS = (
    "DROP TABLE paiement",
    "ALTER TABLE facture DISABLE TRIGGER ALL",
    "ALTER TABLE paiement ADD COLUMN cachee integer",
    "CREATE TABLE intrus (id integer)",
    "TRUNCATE paiement",
    "DELETE FROM paiement",
    "DELETE FROM demande",
    "DELETE FROM facture",
    "UPDATE facture SET montant = 1",
    "DELETE FROM journal_statut",
    "UPDATE journal_statut SET motif = 'x'",
    "DELETE FROM consultation_donnees",
    "UPDATE consultation_donnees SET objet = 'dossier'",
    "DELETE FROM reparateur",
    "UPDATE alembic_version SET version_num = 'x'",
    "CREATE ROLE intrus",
    "SET session_replication_role = replica",
)


def test_ce_que_lapplication_ne_peut_pas_faire(limite: Engine) -> None:
    acceptes = []
    for ordre in INTERDITS:
        try:
            with limite.connect() as connexion:
                connexion.execute(text(ordre))  # jamais validé : rien n'est modifié
        except ProgrammingError as erreur:
            # 42501 : droit insuffisant, et non une erreur de syntaxe.
            assert erreur.orig.sqlstate == "42501", (ordre, erreur)
        else:
            acceptes.append(ordre)

    assert acceptes == []


def test_la_commande_se_relance(base_reelle: Engine, limite: Engine) -> None:
    """Après chaque migration, ou pour changer le mot de passe."""
    nouveau = "un-autre-mot-de-passe-d-essai"
    role_application.preparer(base_reelle, ROLE, nouveau)

    engine = create_engine(base_reelle.url.set(username=ROLE, password=nouveau))
    with engine.connect() as connexion:
        assert connexion.scalar(text("SELECT current_user")) == ROLE
        assert (
            connexion.scalar(
                text("SELECT count(*) FROM demande WHERE cree_le < :t"), {"t": maintenant()}
            )
            == 0
        )
    engine.dispose()


def test_un_role_qui_administre_est_refuse(base_reelle: Engine, limite: Engine) -> None:
    with base_reelle.begin() as connexion:
        connexion.execute(text(f"ALTER ROLE {ROLE} CREATEDB"))

    with pytest.raises(ErreurMetier) as erreur:
        role_application.preparer(base_reelle, ROLE, SECRET)

    assert erreur.value.code == "role_trop_puissant"


@pytest.mark.parametrize(
    ("nom", "secret", "code"),
    [(ROLE, "trop-court", "mot_de_passe_court"), (None, SECRET, "role_proprietaire")],
)
def test_demandes_refusees(base_reelle: Engine, nom, secret, code) -> None:
    with pytest.raises(ErreurMetier) as erreur:
        role_application.preparer(base_reelle, nom or base_reelle.url.username, secret)

    assert erreur.value.code == code
