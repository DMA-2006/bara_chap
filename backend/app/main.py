from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.core.debit import LimiteDebit
from app.core.entetes import EnTetesDeSecurite
from app.core.errors import installer_gestion_des_erreurs
from app.core.journal import JournalDesRefus
from app.core.limites import LimiteTailleRequete
from app.core.mesures import MesureDesRequetes


def create_app() -> FastAPI:
    reglages = get_settings()
    docs_enabled = reglages.environment != "prod"
    app = FastAPI(
        title="BARA'CHAP API",
        version="0.1.0",
        docs_url="/docs" if docs_enabled else None,
        redoc_url=None,
        openapi_url="/openapi.json" if docs_enabled else None,
    )
    # Le dernier ajouté voit la requête en premier.
    app.add_middleware(LimiteTailleRequete, maximum=reglages.taille_max_requete)
    app.add_middleware(
        LimiteDebit,
        par_minute=reglages.limite_requetes_par_minute,
        connexion_par_minute=reglages.limite_connexion_par_minute,
    )
    # Autour des deux limites : leurs refus sont notés et portent les en-têtes.
    app.add_middleware(JournalDesRefus)
    app.add_middleware(EnTetesDeSecurite)
    # Autour de tout le reste : les refus des limites comptent aussi dans les mesures.
    app.add_middleware(MesureDesRequetes)
    if reglages.hotes:
        app.add_middleware(TrustedHostMiddleware, allowed_hosts=reglages.hotes)
    if reglages.origines_autorisees:
        # En dernier : un refus (requête trop grosse) doit aussi être lisible par le site.
        # Pas de cookies : la connexion passe par l'en-tête Authorization.
        app.add_middleware(
            CORSMiddleware,
            allow_origins=reglages.origines_autorisees,
            allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
            allow_headers=["Authorization", "Content-Type"],
            expose_headers=["Retry-After"],
        )
    installer_gestion_des_erreurs(app)
    app.include_router(api_router)
    return app


app = create_app()
