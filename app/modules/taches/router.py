from fastapi import APIRouter

from app.core.database import DbSession
from app.modules.auth.dependencies import Admin
from app.modules.taches import service
from app.modules.taches.schemas import TacheLue

router = APIRouter(prefix="/admin/taches", tags=["tâches planifiées"])


@router.get("", response_model=list[TacheLue])
def lister(admin: Admin, db: DbSession):
    """Les tâches planifiées tournent-elles ?"""
    return service.lister(db)
