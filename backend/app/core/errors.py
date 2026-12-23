import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import TimeoutError as PoolSature

logger = logging.getLogger(__name__)


class ErreurMetier(Exception):
    """Refus prévu par l'application. Le « code » est stable et lisible par les frontends."""

    def __init__(
        self,
        statut: int,
        code: str,
        message: str,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.statut = statut
        self.code = code
        self.message = message
        self.headers = headers


async def _repondre(request: Request, erreur: ErreurMetier) -> JSONResponse:
    return JSONResponse(
        {"detail": erreur.message, "code": erreur.code},
        status_code=erreur.statut,
        headers=erreur.headers,
    )


async def _saturation(request: Request, erreur: PoolSature) -> JSONResponse:
    """Plus aucune connexion à la base disponible : le client peut réessayer."""
    logger.error("Connexions à la base épuisées")
    return JSONResponse(
        {"detail": "Serveur très sollicité, réessayer", "code": "serveur_sature"},
        status_code=503,
        headers={"Retry-After": "5"},
    )


def installer_gestion_des_erreurs(app: FastAPI) -> None:
    app.add_exception_handler(ErreurMetier, _repondre)
    app.add_exception_handler(PoolSature, _saturation)
