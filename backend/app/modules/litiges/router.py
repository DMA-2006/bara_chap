import uuid

from fastapi import APIRouter

from app.core.database import DbSession
from app.modules.auth.dependencies import Admin, ClientOuInterne, ReparateurConnecte
from app.modules.demandes.router import VueDemande, vues
from app.modules.interventions.router import vue_mission
from app.modules.interventions.schemas import InterventionReparateur
from app.modules.litiges import service
from app.modules.litiges.schemas import Arbitrage, Signalement

router = APIRouter(tags=["litiges"])


@router.post("/demandes/{demande_id}/litige", response_model=VueDemande)
def ouvrir(
    demande_id: uuid.UUID, donnees: Signalement, utilisateur: ClientOuInterne, db: DbSession
):
    """Conteste le travail, entre l'affectation et la validation."""
    demande = service.ouvrir(db, demande_id, utilisateur, donnees.motif)
    return vues(db, [demande], utilisateur)[0]


@router.post("/moi/interventions/{intervention_id}/litige", response_model=InterventionReparateur)
def signaler(
    intervention_id: uuid.UUID,
    donnees: Signalement,
    reparateur: ReparateurConnecte,
    db: DbSession,
):
    """Signale un blocage sur place : BARA'CHAP tranche."""
    return vue_mission(db, service.signaler(db, reparateur, intervention_id, donnees.motif))


@router.post("/demandes/{demande_id}/litige/trancher", response_model=VueDemande)
def trancher(demande_id: uuid.UUID, donnees: Arbitrage, admin: Admin, db: DbSession):
    demande = service.trancher(db, demande_id, donnees, admin)
    return vues(db, [demande], admin)[0]
