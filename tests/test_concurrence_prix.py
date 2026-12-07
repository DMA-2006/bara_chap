"""Actions simultanées sur les offres et les devis, avec de vraies connexions."""

import uuid
from collections import Counter
from datetime import date
from threading import Barrier

from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session

from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.demandes import service as demandes
from app.modules.demandes.models import Demande, JournalStatut, Statut
from app.modules.demandes.schemas import DemandeCreation
from app.modules.devis import service as devis
from app.modules.devis.models import Devis, StatutDevis
from app.modules.devis.schemas import DevisCreation
from app.modules.offres import service as offres
from app.modules.offres.models import Offre
from app.modules.offres.schemas import Consultation, PrixPropose
from app.modules.reparateurs.models import Reparateur, StatutReparateur
from tests.parallele import SIMULTANEES, en_parallele


class Scene:
    """Une demande en qualification et huit réparateurs validés."""

    def __init__(self, engine: Engine) -> None:
        with Session(engine, expire_on_commit=False) as db:
            cliente = comptes.ajouter_utilisateur(
                db, "cliente@exemple.ci", "+2250766666666", "Cliente", Role.CLIENT
            )
            entreprise = EntrepriseCreation(
                nom="Maquis", commune="cocody", adresse="Zone 4", contact_facturation="x"
            )
            comptes.ajouter_entreprise(db, cliente, entreprise)
            operateur = comptes.ajouter_utilisateur(
                db, "operatrice@exemple.ci", "+2250755555555", "Opératrice", Role.OPERATEUR
            )
            self.reparateurs = []
            for rang in range(SIMULTANEES):
                utilisateur = comptes.ajouter_utilisateur(
                    db,
                    f"reparateur{rang}@exemple.ci",
                    f"+22505444444{rang:02d}",
                    f"Réparateur {rang}",
                    Role.REPARATEUR,
                )
                db.add(
                    Reparateur(
                        utilisateur=utilisateur,
                        metiers=["plomberie"],
                        communes=["cocody"],
                        numero_paiement=utilisateur.telephone,
                        contrat_signe_le=date(2026, 11, 1),
                        identite_verifiee_le=date(2026, 11, 1),
                        statut=StatutReparateur.VALIDE,
                    )
                )
                self.reparateurs.append(utilisateur.id)
            db.commit()
            saisie = DemandeCreation(
                cle_envoi=uuid.uuid4(), categorie="plomberie", description="Fuite"
            )
            self.demande = demandes.creer(db, cliente, saisie)[0].id
            demandes.prendre_en_charge(db, self.demande, operateur)
            self.cliente, self.operateur = cliente.id, operateur.id

    def consultation(self, rang: int) -> Consultation:
        return Consultation(reparateur_id=self.reparateurs[rang], description="Fuite sous évier")

    def offres_chiffrees(self, engine: Engine, nombre: int) -> list[uuid.UUID]:
        identifiants = []
        for rang in range(nombre):
            with Session(engine, expire_on_commit=False) as db:
                operateur = db.get(Utilisateur, self.operateur)
                offre = offres.consulter(db, self.demande, self.consultation(rang), operateur)[0]
                reparateur = db.get(Utilisateur, self.reparateurs[rang])
                prix = PrixPropose(prix_main_oeuvre=30_000, prix_materiaux=0, delai_heures=24)
                offres.proposer_prix(db, reparateur, offre.id, prix)
                identifiants.append(offre.id)
        return identifiants


def compter(engine: Engine, modele) -> int:
    with Session(engine) as db:
        return db.scalar(select(func.count()).select_from(modele))


def test_jamais_plus_de_trois_reparateurs_consultes(base_reelle: Engine) -> None:
    scene = Scene(base_reelle)

    def consulter(db: Session, rang: int):
        operateur = db.get(Utilisateur, scene.operateur)
        offres.consulter(db, scene.demande, scene.consultation(rang), operateur)
        return "ok"

    resultats = en_parallele(base_reelle, consulter)

    assert Counter(resultats) == {"ok": 3, "trop_de_reparateurs": SIMULTANEES - 3}
    assert compter(base_reelle, Offre) == 3


def test_un_seul_devis_envoye(base_reelle: Engine) -> None:
    scene = Scene(base_reelle)
    identifiants = scene.offres_chiffrees(base_reelle, 3)

    def envoyer(db: Session, rang: int):
        operateur = db.get(Utilisateur, scene.operateur)
        saisie = DevisCreation(offre_id=identifiants[rang % 3], prix_client=60_000)
        devis.envoyer(db, scene.demande, saisie, operateur)
        return "ok"

    resultats = en_parallele(base_reelle, envoyer)

    assert Counter(resultats) == {"ok": 1, "transition_interdite": SIMULTANEES - 1}
    assert compter(base_reelle, Devis) == 1


def test_accord_et_refus_simultanes(base_reelle: Engine) -> None:
    scene = Scene(base_reelle)
    [offre_id] = scene.offres_chiffrees(base_reelle, 1)
    with Session(base_reelle, expire_on_commit=False) as db:
        operateur = db.get(Utilisateur, scene.operateur)
        saisie = DevisCreation(offre_id=offre_id, prix_client=60_000)
        devis_id = devis.envoyer(db, scene.demande, saisie, operateur).id

    tous_ont_lu = Barrier(SIMULTANEES)

    def repondre(db: Session, rang: int):
        cliente = db.get(Utilisateur, scene.cliente)
        # Chacun a lu le devis « envoyé » avant que quiconque ne réponde.
        lu = db.get(Devis, devis_id)
        tous_ont_lu.wait(timeout=30)
        if rang % 2:
            devis.refuser(db, scene.demande, devis_id, cliente, None)
            return "refus" if lu else "introuvable"
        devis.accepter(db, scene.demande, devis_id, cliente)
        return "accord" if lu else "introuvable"

    resultats = Counter(en_parallele(base_reelle, repondre))

    # La première réponse l'emporte ; les envois du même choix sont des répétitions.
    assert resultats["devis_clos"] == SIMULTANEES // 2
    assert resultats["accord"] in (0, SIMULTANEES // 2)
    assert resultats["refus"] == SIMULTANEES // 2 - resultats["accord"]
    with Session(base_reelle) as db:
        final = db.get(Devis, devis_id).statut
        statut = db.get(Demande, scene.demande).statut
    attendu = (
        (StatutDevis.ACCEPTE, Statut.DEVIS_ENVOYE)
        if resultats["accord"]
        else (StatutDevis.REFUSE, Statut.DEVIS_REFUSE)
    )
    assert (final, statut) == attendu
    # Création, prise en charge, envoi du devis, et le refus s'il a gagné.
    assert compter(base_reelle, JournalStatut) == (3 if resultats["accord"] else 4)
