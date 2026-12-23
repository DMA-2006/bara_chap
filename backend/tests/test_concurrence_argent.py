"""Actions simultanées sur l'argent : factures, soldes, retenues et plafond."""

import uuid
from collections import Counter
from datetime import timedelta

import pytest
from sqlalchemy import Engine, select, update
from sqlalchemy.orm import Session

from app.modules.comptes.models import Entreprise, Utilisateur
from app.modules.demandes import service as demandes
from app.modules.demandes.models import Demande, Statut
from app.modules.demandes.schemas import DemandeCreation
from app.modules.devis import service as devis
from app.modules.devis.models import Devis
from app.modules.devis.schemas import DevisCreation
from app.modules.factures import relances
from app.modules.factures import service as factures
from app.modules.factures.models import Facture, RelanceFacture
from app.modules.interventions import service as interventions
from app.modules.interventions.models import Intervention, ModeValidation
from app.modules.offres import service as offres
from app.modules.offres.schemas import Consultation, PrixPropose
from app.modules.paiements import retenues
from app.modules.paiements import service as paiements
from app.modules.paiements.models import Imputation, Paiement
from app.modules.paiements.schemas import ImputationSaisie, PaiementSaisie, RetenueSaisie
from app.modules.parametres.models import Parametre
from tests.parallele import SIMULTANEES, en_parallele
from tests.test_concurrence_prix import Scene, compter
from tests.test_concurrence_terrain import Chantier, statuts_atteints


class Dossier(Chantier):
    """Un travail validé : l'état posé en base, sans rejouer les photos."""

    def __init__(self, engine: Engine) -> None:
        super().__init__(engine)
        self.preparer_affectation(engine)
        with Session(engine, expire_on_commit=False) as db:
            operateur = db.get(Utilisateur, self.operateur)
            mission = interventions.affecter(db, self.demande, self.creneau(), operateur)
            mission.debut_le = mission.fin_le = mission.validee_le = mission.affectee_le
            mission.fin_garantie_le = mission.affectee_le
            mission.mode_validation = ModeValidation.CLIENT
            db.execute(
                update(Demande).where(Demande.id == self.demande).values(statut=Statut.VALIDEE)
            )
            db.commit()
        self.reparateur = self.reparateurs[0]

    def admin_de(self, db: Session) -> Utilisateur:
        return db.get(Utilisateur, self.admin)

    def facturer(self, db: Session, rang: int = 0) -> bool:
        return factures.emettre(db, self.demande, self.admin_de(db))[1]

    def verser(self, db: Session, rang: int, objet: str, montant: int, **champs) -> str:
        saisie = PaiementSaisie(
            objet=objet, montant=montant, moyen="wave", reference_externe=f"V-{rang}", **champs
        )
        paiements.enregistrer(db, self.demande, saisie, self.admin_de(db))
        return "ok"

    def tous_les_dossiers(self, engine: Engine) -> list[uuid.UUID]:
        """Autant de dossiers validés que d'actions simultanées : le premier, recopié."""
        with Session(engine, expire_on_commit=False) as db:
            client = db.get(Utilisateur, self.cliente)
            modeles = [db.scalars(select(Devis)).one(), db.scalars(select(Intervention)).one()]
            autres = []
            for _ in range(SIMULTANEES - 1):
                saisie = DemandeCreation(
                    cle_envoi=uuid.uuid4(), categorie="plomberie", description="Fuite"
                )
                autres.append(demandes.creer(db, client, saisie)[0].id)
            db.execute(update(Demande).where(Demande.id.in_(autres)).values(statut=Statut.VALIDEE))
            for demande_id in autres:
                for modele in modeles:
                    champs = {
                        colonne.key: getattr(modele, colonne.key)
                        for colonne in modele.__table__.columns
                        if colonne.key not in ("id", "demande_id")
                    }
                    db.add(type(modele)(demande_id=demande_id, **champs))
            db.commit()
        return [self.demande, *autres]


def test_une_seule_facture(base_reelle: Engine) -> None:
    dossier = Dossier(base_reelle)

    resultats = en_parallele(base_reelle, dossier.facturer)

    assert Counter(resultats) == {True: 1, False: SIMULTANEES - 1}
    assert compter(base_reelle, Facture) == 1
    assert statuts_atteints(base_reelle, Statut.FACTUREE) == 1


def test_numerotation_sans_trou(base_reelle: Engine) -> None:
    """Des factures de dossiers différents, émises au même instant."""
    dossier = Dossier(base_reelle)
    toutes = dossier.tous_les_dossiers(base_reelle)

    def emettre(db: Session, rang: int):
        facture, _ = factures.emettre(db, toutes[rang], dossier.admin_de(db))
        return facture.rang

    resultats = en_parallele(base_reelle, emettre)

    assert sorted(resultats) == list(range(1, SIMULTANEES + 1))


def test_des_soldes_au_meme_instant(base_reelle: Engine) -> None:
    dossier = Dossier(base_reelle)
    with Session(base_reelle, expire_on_commit=False) as db:
        dossier.facturer(db)

    resultats = en_parallele(
        base_reelle, lambda db, rang: dossier.verser(db, rang, "solde", 36_000)
    )

    assert Counter(resultats) == {"ok": 1, "solde_non_attendu": SIMULTANEES - 1}
    assert statuts_atteints(base_reelle, Statut.CLOTUREE) == 1


def test_le_reparateur_nest_pas_paye_deux_fois(base_reelle: Engine) -> None:
    dossier = Dossier(base_reelle)

    resultats = en_parallele(
        base_reelle,
        lambda db, rang: dossier.verser(
            db, rang, "main_oeuvre", 30_000, reparateur_id=dossier.reparateur
        ),
    )

    assert Counter(resultats) == {"ok": 1, "montant_non_du": SIMULTANEES - 1}
    assert compter(base_reelle, Paiement) == 2  # l'acompte et un seul versement


def test_une_relance_part_une_seule_fois(base_reelle: Engine) -> None:
    """Plusieurs exécutions au même instant : un seul e-mail, et aucune erreur."""
    dossier = Dossier(base_reelle)
    with Session(base_reelle, expire_on_commit=False) as db:
        dossier.facturer(db)
        for cle, valeur in (("heure_ouverture", 0), ("heure_fermeture", 24)):
            db.get(Parametre, cle).valeur = valeur
        db.get(Parametre, "jours_ouvres_par_semaine").valeur = 7
        db.commit()
        instant = db.scalars(select(Facture)).one().emise_le + timedelta(days=3, hours=1)
    messages = []

    class Courriel:
        def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
            messages.append(texte)

    resultats = en_parallele(
        base_reelle, lambda db, rang: relances.envoyer_les_relances(db, Courriel, instant)
    )

    assert sum(bilan.traites for bilan in resultats) == 1
    assert sum(bilan.echecs for bilan in resultats) == 0
    assert len(messages) == compter(base_reelle, RelanceFacture) == 1


@pytest.mark.parametrize("dossiers", ["un seul dossier", "des dossiers différents"])
def test_on_ne_preleve_pas_deux_fois_la_meme_retenue(base_reelle: Engine, dossiers) -> None:
    """Sur des dossiers différents, seul le verrou par réparateur les départage."""
    dossier = Dossier(base_reelle)
    if dossiers == "un seul dossier":
        cibles = [dossier.demande] * SIMULTANEES
    else:
        cibles = dossier.tous_les_dossiers(base_reelle)
    with Session(base_reelle, expire_on_commit=False) as db:
        saisie = RetenueSaisie(
            cle_envoi=uuid.uuid4(), demande_id=dossier.demande, montant=10_000, motif="Casse"
        )
        retenues.creer(db, dossier.reparateur, saisie, dossier.admin_de(db))

    def imputer(db: Session, rang: int):
        saisie = ImputationSaisie(
            cle_envoi=uuid.uuid4(), reparateur_id=dossier.reparateur, montant=10_000
        )
        retenues.imputer(db, cibles[rang], saisie, dossier.admin_de(db))
        return "ok"

    resultats = en_parallele(base_reelle, imputer)

    assert Counter(resultats) == {"ok": 1, "retenue_insuffisante": SIMULTANEES - 1}
    assert compter(base_reelle, Imputation) == 1


def test_des_accords_simultanes_respectent_le_plafond(base_reelle: Engine) -> None:
    """Huit devis de la même entreprise acceptés ensemble : un seul tient sous le plafond."""
    scene = Scene(base_reelle)
    with Session(base_reelle, expire_on_commit=False) as db:
        client = db.get(Utilisateur, scene.cliente)
        operateur = db.get(Utilisateur, scene.operateur)
        envois = []
        for _ in range(SIMULTANEES):
            saisie = DemandeCreation(
                cle_envoi=uuid.uuid4(), categorie="plomberie", description="Fuite"
            )
            demande_id = demandes.creer(db, client, saisie)[0].id
            demandes.prendre_en_charge(db, demande_id, operateur)
            consultation = Consultation(
                reparateur_id=scene.reparateurs[0], description="Fuite à réparer"
            )
            offre, _ = offres.consulter(db, demande_id, consultation, operateur)
            prix = PrixPropose(prix_main_oeuvre=30_000, prix_materiaux=12_000, delai_heures=24)
            reparateur = db.get(Utilisateur, scene.reparateurs[0])
            offres.proposer_prix(db, reparateur, offre.id, prix)
            saisie_devis = DevisCreation(offre_id=offre.id, prix_client=60_000)
            envois.append((demande_id, devis.envoyer(db, demande_id, saisie_devis, operateur).id))
        db.execute(update(Entreprise).values(plafond_encours=40_000))
        db.commit()

    def accepter(db: Session, rang: int):
        demande_id, devis_id = envois[rang]
        devis.accepter(db, demande_id, devis_id, db.get(Utilisateur, scene.cliente))
        return "ok"

    resultats = en_parallele(base_reelle, accepter)

    assert Counter(resultats) == {"ok": 1, "plafond_encours_depasse": SIMULTANEES - 1}
