from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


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


def installer_gestion_des_erreurs(app: FastAPI) -> None:
    app.add_exception_handler(ErreurMetier, _repondre)
