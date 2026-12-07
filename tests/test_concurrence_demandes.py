"""Actions simultanées sur les demandes, avec de vraies connexions."""

import uuid
from collections import Counter
from threading import Barrier

from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.demandes import service
from app.modules.demandes.models import Demande, JournalStatut
from app.modules.demandes.schemas import DemandeCreation
from tests.parallele import SIMULTANEES, en_parallele


def preparer(engine: Engine) -> tuple[uuid.UUID, list[uuid.UUID]]:
    with Session(engine) as db:
        client = comptes.ajouter_utilisateur(
            db, "cliente@exemple.ci", "+2250766666666", "Cliente", Role.CLIENT
        )
        entreprise = EntrepriseCreation(
            nom="Maquis", commune="cocody", adresse="Zone 4", contact_facturation="x"
        )
        comptes.ajouter_entreprise(db, client, entreprise)
        operateurs = [
            comptes.ajouter_utilisateur(
                db, f"op{i}@exemple.ci", f"+22507555555{i:02d}", f"Op {i}", Role.OPERATEUR
            )
            for i in range(SIMULTANEES)
        ]
        db.commit()
        return client.id, [o.id for o in operateurs]


def saisie() -> DemandeCreation:
    return DemandeCreation(cle_envoi=uuid.uuid4(), categorie="plomberie", description="Fuite")


def test_une_seule_demande_pour_des_envois_simultanes(base_reelle: Engine) -> None:
    client_id, _ = preparer(base_reelle)
    donnees = saisie()

    def creer(db: Session, rang: int):
        return service.creer(db, db.get(Utilisateur, client_id), donnees)[1]

    resultats = en_parallele(base_reelle, creer)

    assert Counter(resultats) == {True: 1, False: SIMULTANEES - 1}
    with Session(base_reelle) as db:
        assert db.scalar(select(func.count()).select_from(Demande)) == 1


def test_un_seul_operateur_prend_la_demande(base_reelle: Engine) -> None:
    client_id, operateurs = preparer(base_reelle)
    with Session(base_reelle) as db:
        demande_id = service.creer(db, db.get(Utilisateur, client_id), saisie())[0].id

    tous_ont_lu = Barrier(SIMULTANEES)

    def prendre(db: Session, rang: int):
        operateur = db.get(Utilisateur, operateurs[rang])
        # Chacun lit la demande « NOUVELLE » avant que quiconque ne la modifie. La
        # variable la garde en mémoire : seule une relecture après verrou l'actualise.
        lue = db.get(Demande, demande_id)
        tous_ont_lu.wait(timeout=30)
        service.prendre_en_charge(db, demande_id, operateur)
        return "ok" if lue else "introuvable"

    resultats = en_parallele(base_reelle, prendre)

    assert Counter(resultats) == {"ok": 1, "transition_interdite": SIMULTANEES - 1}
    with Session(base_reelle) as db:
        assert db.scalar(select(func.count()).select_from(JournalStatut)) == 2
