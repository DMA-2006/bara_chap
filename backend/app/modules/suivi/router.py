import uuid

from fastapi import APIRouter

from app.core.database import DbSession
from app.modules.auth.dependencies import ClientOuInterne, ReparateurConnecte
from app.modules.geo.schemas import NouvellePosition
from app.modules.suivi import service
from app.modules.suivi.schemas import Suivi

router = APIRouter(tags=["suivi en route"])

TRAJET = "/moi/interventions/{intervention_id}/trajet"


@router.put(TRAJET, response_model=Suivi)
def partager_ma_position(
    intervention_id: uuid.UUID,
    position: NouvellePosition,
    reparateur: ReparateurConnecte,
    db: DbSession,
):
    """En route vers le client : à envoyer toutes les 10 à 20 secondes."""
    return service.partager(db, reparateur, intervention_id, position)


@router.get(TRAJET, response_model=Suivi)
def mon_trajet(intervention_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return service.du_reparateur(db, reparateur, intervention_id)


@router.post(TRAJET + "/arreter", response_model=Suivi)
def arreter_le_partage(intervention_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return service.arreter(db, reparateur, intervention_id)


@router.get("/demandes/{demande_id}/suivi", response_model=Suivi)
def suivre(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    """Où est le réparateur attendu, et à quelle distance du lieu."""
    return service.de_la_demande(db, demande_id, utilisateur)
