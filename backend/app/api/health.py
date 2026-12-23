import logging
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.database import get_db

logger = logging.getLogger(__name__)

router = APIRouter(tags=["santé"])


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    database: Literal["ok"] = "ok"


@router.get(
    "/health",
    response_model=Health,
    responses={status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "Base injoignable"}},
)
def health(db: Annotated[Session, Depends(get_db)]) -> Health:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        # Le détail technique reste dans les journaux, jamais dans la réponse.
        logger.exception("La base de données ne répond pas")
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Base de données indisponible"
        ) from error
    return Health()
