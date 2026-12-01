from typing import Annotated

from fastapi import APIRouter, Query

from app.core.database import DbSession
from app.modules.auth.dependencies import Admin
from app.modules.indicateurs import service
from app.modules.indicateurs.schemas import TableauDeBord

router = APIRouter(prefix="/admin/indicateurs", tags=["indicateurs"])


@router.get("", response_model=TableauDeBord)
def lire(
    admin: Admin,
    db: DbSession,
    mois: Annotated[
        str | None,
        Query(pattern=r"^20[0-9]{2}-(0[1-9]|1[0-2])$", description="AAAA-MM ; le mois en cours"),
    ] = None,
):
    """Les dix indicateurs de réussite sur un mois."""
    return service.tableau_de_bord(db, mois)
