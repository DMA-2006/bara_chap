import uuid

from fastapi import APIRouter, Response, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Interne, ReparateurConnecte
from app.modules.opportunites import service
from app.modules.opportunites.schemas import InteretInterne, InteretLu, Opportunite
from app.modules.referentiel import Commune, Metier

router = APIRouter(tags=["opportunités"])


@router.get("/moi/opportunites", response_model=list[Opportunite])
def lister(
    reparateur: ReparateurConnecte,
    db: DbSession,
    page: Pagination,
    metier: Metier | None = None,
    commune: Commune | None = None,
):
    """Besoins encore à prendre, dans mes métiers et mes communes. Les plus proches d'abord
    (distance arrondie, jamais l'adresse), puis les plus récents."""
    return service.lister(db, reparateur.id, metier, commune, page.limite, page.decalage)


@router.post(
    "/moi/opportunites/{demande_id}/interet",
    response_model=InteretLu,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Intérêt déjà signalé"}},
)
def marquer_interet(
    demande_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession, response: Response
):
    interet, cree = service.marquer_interet(db, reparateur.id, demande_id)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return interet


@router.delete("/moi/opportunites/{demande_id}/interet", status_code=status.HTTP_204_NO_CONTENT)
def retirer_interet(demande_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession) -> None:
    service.retirer_interet(db, reparateur.id, demande_id)


@router.get("/demandes/{demande_id}/interets", response_model=list[InteretInterne])
def lister_interets(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    """Prestataires qui se sont dits intéressés : l'équipe peut les consulter (offres)."""
    return service.lister_interets(db, demande_id)
