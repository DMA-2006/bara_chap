import uuid

from fastapi import APIRouter, Response, status
from sqlalchemy.orm import Session

from app.core.database import DbSession
from app.modules.auth.dependencies import ClientOuInterne, Interne
from app.modules.comptes.models import Role
from app.modules.garantie import service
from app.modules.garantie.models import RetourGarantie, StatutRetour
from app.modules.garantie.schemas import (
    Cloture,
    Panne,
    Planification,
    RetourClient,
    RetourInterne,
)
from app.modules.interventions.models import Intervention

router = APIRouter(prefix="/demandes/{demande_id}/garantie", tags=["garantie"])

VueRetour = RetourInterne | RetourClient


def _vue(db: Session, retour: RetourGarantie, interne: bool) -> VueRetour:
    refuse = retour.statut == StatutRetour.REFUSE
    champs = dict(
        id=retour.id,
        statut=retour.statut,
        description=retour.description,
        signale_le=retour.signale_le,
        creneau_debut=retour.creneau_debut,
        creneau_fin=retour.creneau_fin,
        cloture_le=retour.cloture_le,
        motif_refus=retour.cloture_motif if refuse else None,
    )
    if not interne:
        return RetourClient(**champs)
    mission = db.get_one(Intervention, retour.intervention_id)
    return RetourInterne(
        **champs,
        intervention_id=retour.intervention_id,
        reparateur_id=mission.reparateur_id,
        reparateur_nom=mission.reparateur.nom,
        signale_par=retour.signale_par,
        consigne=retour.consigne,
        planifie_par=retour.planifie_par,
        cloture_par=retour.cloture_par,
        cloture_motif=retour.cloture_motif,
    )


@router.post(
    "",
    response_model=VueRetour,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Panne déjà signalée"}},
)
def signaler(
    demande_id: uuid.UUID,
    donnees: Panne,
    utilisateur: ClientOuInterne,
    db: DbSession,
    response: Response,
):
    """La même panne revient pendant la garantie : demander un retour gratuit."""
    retour, cree = service.signaler(db, demande_id, utilisateur, donnees.description)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return _vue(db, retour, utilisateur.role != Role.CLIENT)


@router.get("", response_model=list[VueRetour])
def lister(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    interne = utilisateur.role != Role.CLIENT
    return [_vue(db, r, interne) for r in service.lister(db, demande_id, utilisateur)]


@router.post("/{retour_id}/planifier", response_model=RetourInterne)
def planifier(
    demande_id: uuid.UUID,
    retour_id: uuid.UUID,
    donnees: Planification,
    interne: Interne,
    db: DbSession,
):
    retour = service.planifier(db, demande_id, retour_id, donnees, interne)
    return _vue(db, retour, interne=True)


@router.post("/{retour_id}/cloturer", response_model=RetourInterne)
def cloturer(
    demande_id: uuid.UUID, retour_id: uuid.UUID, donnees: Cloture, interne: Interne, db: DbSession
):
    """Constate l'issue : réalisé, non honoré par le réparateur, ou panne non couverte."""
    retour = service.cloturer(db, demande_id, retour_id, donnees, interne)
    return _vue(db, retour, interne=True)
