"""Ouverture d'un litige (T14) et décision de l'administrateur (T15 à T19).

Un litige est un statut et un motif dans le journal. Tant qu'il est ouvert, rien ne se
valide tout seul et rien ne se verse au réparateur.
"""

import uuid

from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.capacites import role_client
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Annulation, Demande, Initiative, Statut
from app.modules.devis import effets as devis
from app.modules.echanges.models import Phase
from app.modules.interventions import effets as missions
from app.modules.interventions import service as interventions
from app.modules.interventions.models import Intervention, ModeValidation
from app.modules.litiges.schemas import Arbitrage, Decision
from app.modules.paiements import soldes

# D3 : après la validation, le client passe par la garantie.
OUVRABLES = (Statut.AFFECTEE, Statut.EN_COURS, Statut.PREUVES_ENVOYEES)


def _ouvrir(db: Session, demande: Demande, acteur: Acteur, auteur_id: uuid.UUID, motif: str):
    """La demande est verrouillée. Un litige déjà ouvert est un renvoi."""
    if demande.statut == Statut.EN_LITIGE:
        return
    # Le délai de réponse peut être passé sans que la tâche planifiée ait tourné.
    if interventions.valider_si_echu(db, demande.id):
        db.commit()
    if demande.statut not in OUVRABLES:
        raise ErreurMetier(
            409,
            "litige_impossible",
            "Un litige s'ouvre entre l'affectation et la validation. Ensuite : la garantie",
        )
    etats.changer_statut(db, demande.id, Statut.EN_LITIGE, acteur, auteur_id, motif)


def ouvrir(db: Session, demande_id: uuid.UUID, auteur: Utilisateur, motif: str) -> Demande:
    """Par le client, ou par le personnel pour le client ou le réparateur."""
    demandes.demande_accessible(db, demande_id, auteur)
    demande = etats.verrouiller_demande(db, demande_id)
    _ouvrir(db, demande, etats.acteur_de(role_client(auteur)), auteur.id, motif)

    db.commit()
    return demande


def signaler(
    db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID, motif: str
) -> Intervention:
    """Le réparateur signale un blocage sur sa mission."""
    mission = interventions.verrouiller_mon_intervention(db, reparateur, intervention_id)
    interventions.exiger_mission_en_main(mission)
    _ouvrir(db, mission.demande, Acteur.REPARATEUR, reparateur.id, motif)
    db.commit()
    return mission


def _verifier_indemnite(db: Session, mission: Intervention, indemnite: int) -> None:
    maximum = sum(soldes.cout_de_la_mission(db, mission))
    if indemnite > maximum:
        raise ErreurMetier(
            409, "indemnite_excessive", f"L'indemnité ne peut pas dépasser {maximum} F"
        )


def trancher(db: Session, demande_id: uuid.UUID, arbitrage: Arbitrage, admin: Utilisateur):
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut != Statut.EN_LITIGE:
        raise ErreurMetier(409, "pas_de_litige", "Aucun litige n'est ouvert sur cette demande")
    mission = missions.active(db, demande_id)

    def passer_a(statut: Statut) -> None:
        etats.changer_statut(db, demande_id, statut, Acteur.ADMIN, admin.id, arbitrage.motif)

    match arbitrage.decision:
        case Decision.REPRENDRE_AVANT_TRAVAUX:
            if mission.debut_le:
                raise ErreurMetier(
                    409, "travaux_commences", "Les travaux ont commencé : les reprendre"
                )
            passer_a(Statut.AFFECTEE)
        case Decision.REPRENDRE_TRAVAUX:
            if not mission.debut_le:
                raise ErreurMetier(
                    409, "travaux_non_commences", "Les travaux n'ont pas encore commencé"
                )
            mission.fin_le = None
            mission.reprise_le = maintenant()
            passer_a(Statut.EN_COURS)
        case Decision.CHANGER_REPARATEUR:
            _verifier_indemnite(db, mission, arbitrage.indemnite_reparateur)
            devis.abandonner_les_complements(db, demande_id)
            missions.retirer(db, mission, arbitrage.motif, arbitrage.indemnite_reparateur)
            passer_a(Statut.ACCEPTEE)
        case Decision.VALIDER:
            interventions.exiger_photos(db, mission, Phase.APRES)
            devis.abandonner_les_complements(db, demande_id)
            mission.fin_le = mission.fin_le or maintenant()
            interventions.valider_la_mission(
                db, mission, ModeValidation.ARBITRAGE, admin.id, arbitrage.motif
            )
        case Decision.ANNULER:
            _annuler(db, demande_id, mission, arbitrage, admin)
            passer_a(Statut.ANNULEE)
    db.commit()
    return demande


def _annuler(
    db: Session,
    demande_id: uuid.UUID,
    mission: Intervention,
    arbitrage: Arbitrage,
    admin: Utilisateur,
) -> None:
    convenu = soldes.total_des_devis(db, demande_id)  # avant d'annuler les devis
    if arbitrage.montant_retenu_client > convenu:
        raise ErreurMetier(
            409, "retenue_excessive", f"Le montant retenu ne peut pas dépasser {convenu} F"
        )
    _verifier_indemnite(db, mission, arbitrage.indemnite_reparateur)
    devis.abandonner_les_complements(db, demande_id)
    missions.retirer(db, mission, arbitrage.motif, arbitrage.indemnite_reparateur)
    devis.a_l_annulation(db, demande_id)
    db.add(
        Annulation(
            demande_id=demande_id,
            initiative=Initiative.LITIGE,
            montant_retenu=arbitrage.montant_retenu_client,
            retenue_max=convenu,
            decidee_par=admin.id,
        )
    )
