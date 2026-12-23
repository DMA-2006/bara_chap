"""Actions simultanées sur l'acompte, l'affectation et la validation."""

from collections import Counter
from datetime import timedelta
from threading import Barrier

from sqlalchemy import Engine, select, update
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, Utilisateur
from app.modules.demandes import service as demandes
from app.modules.demandes.models import Demande, JournalStatut, Statut
from app.modules.demandes.schemas import Localisation
from app.modules.devis import service as devis
from app.modules.devis.schemas import DevisCreation
from app.modules.interventions import service as interventions
from app.modules.interventions.models import Intervention, ModeValidation
from app.modules.interventions.schemas import Affectation
from app.modules.paiements import service as paiements
from app.modules.paiements.models import Paiement
from app.modules.paiements.schemas import PaiementSaisie
from app.modules.reparateurs.models import Reparateur
from tests.parallele import SIMULTANEES, en_parallele
from tests.test_concurrence_prix import Scene, compter


class Chantier(Scene):
    """Un devis accepté, qu'on peut mener plus loin."""

    def __init__(self, engine: Engine) -> None:
        super().__init__(engine)
        [offre_id] = self.offres_chiffrees(engine, 1)
        with Session(engine, expire_on_commit=False) as db:
            self.admin = comptes.ajouter_utilisateur(
                db, "admin@exemple.ci", "+2250733333333", "Admin", Role.ADMIN
            ).id
            db.commit()
            operateur = db.get(Utilisateur, self.operateur)
            saisie = DevisCreation(offre_id=offre_id, prix_client=60_000)
            devis_id = devis.envoyer(db, self.demande, saisie, operateur).id
            devis.accepter(db, self.demande, devis_id, db.get(Utilisateur, self.cliente))

    def acompte(self, db: Session, reference: str) -> bool:
        saisie = PaiementSaisie(
            objet="acompte", montant=24_000, moyen="wave", reference_externe=reference
        )
        admin = db.get(Utilisateur, self.admin)
        return paiements.enregistrer(db, self.demande, saisie, admin)[1]

    def creneau(self) -> Affectation:
        debut = maintenant() + timedelta(days=1)
        return Affectation(creneau_debut=debut, creneau_fin=debut + timedelta(hours=2))

    def preparer_affectation(self, engine: Engine) -> None:
        with Session(engine, expire_on_commit=False) as db:
            self.acompte(db, "REF-1")
            db.get(Reparateur, self.reparateurs[0]).photo_cle = "visage.jpg"
            db.commit()
            lieu = Localisation(
                adresse="Zone 4", contact_nom="Zadi", contact_telephone="0102030405"
            )
            demandes.localiser(db, self.demande, db.get(Utilisateur, self.cliente), lieu)


def statuts_atteints(engine: Engine, statut: Statut) -> int:
    with Session(engine) as db:
        lignes = db.scalars(select(JournalStatut).where(JournalStatut.nouveau_statut == statut))
        return len(lignes.all())


def test_un_paiement_saisi_plusieurs_fois_a_la_fois(base_reelle: Engine) -> None:
    chantier = Chantier(base_reelle)

    resultats = en_parallele(base_reelle, lambda db, rang: chantier.acompte(db, "REF-1"))

    assert Counter(resultats) == {True: 1, False: SIMULTANEES - 1}
    assert compter(base_reelle, Paiement) == 1
    assert statuts_atteints(base_reelle, Statut.ACCEPTEE) == 1


def test_des_acomptes_differents_au_meme_instant(base_reelle: Engine) -> None:
    chantier = Chantier(base_reelle)

    resultats = en_parallele(
        base_reelle, lambda db, rang: chantier.acompte(db, f"REF-{rang}") and "ok"
    )

    # Deux versements de 24 000 F tiennent dans un prix de 60 000 F, pas trois.
    assert Counter(resultats) == {"ok": 2, "montant_excessif": SIMULTANEES - 2}
    assert compter(base_reelle, Paiement) == 2
    assert statuts_atteints(base_reelle, Statut.ACCEPTEE) == 1


def test_une_seule_affectation(base_reelle: Engine) -> None:
    chantier = Chantier(base_reelle)
    chantier.preparer_affectation(base_reelle)

    def affecter(db: Session, rang: int):
        operateur = db.get(Utilisateur, chantier.operateur)
        interventions.affecter(db, chantier.demande, chantier.creneau(), operateur)
        return "ok"

    resultats = en_parallele(base_reelle, affecter)

    assert Counter(resultats) == {"ok": 1, "transition_interdite": SIMULTANEES - 1}
    assert compter(base_reelle, Intervention) == 1


def test_validation_du_client_pendant_la_validation_automatique(base_reelle: Engine) -> None:
    chantier = Chantier(base_reelle)
    chantier.preparer_affectation(base_reelle)
    with Session(base_reelle, expire_on_commit=False) as db:
        operateur = db.get(Utilisateur, chantier.operateur)
        intervention_id = interventions.affecter(
            db, chantier.demande, chantier.creneau(), operateur
        ).id
        # Travaux déjà terminés depuis trois jours, sans passer par les photos.
        db.execute(
            update(Demande)
            .where(Demande.id == chantier.demande)
            .values(statut=Statut.PREUVES_ENVOYEES)
        )
        db.execute(
            update(Intervention)
            .where(Intervention.id == intervention_id)
            .values(fin_le=maintenant() - timedelta(days=3))
        )
        db.commit()

    tous_ont_lu = Barrier(SIMULTANEES)

    def valider(db: Session, rang: int):
        # Chacun a lu le dossier « en attente » avant que quiconque ne le valide.
        _lus = (db.get(Demande, chantier.demande), db.get(Intervention, intervention_id))
        tous_ont_lu.wait(timeout=30)
        if rang % 2:
            return interventions.valider_les_interventions_echues(db).traites
        client = db.get(Utilisateur, chantier.cliente)
        return interventions.valider(db, chantier.demande, client).mode_validation

    resultats = en_parallele(base_reelle, valider)

    assert statuts_atteints(base_reelle, Statut.VALIDEE) == 1
    with Session(base_reelle) as db:
        mode = db.get(Intervention, intervention_id).mode_validation
    # Chaque envoi du client reçoit la validation retenue, quel qu'en soit l'auteur.
    assert resultats[::2] == [mode] * (SIMULTANEES // 2)
    assert sum(resultats[1::2]) == (1 if mode == ModeValidation.AUTO else 0)
