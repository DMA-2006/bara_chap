"""Note les requêtes refusées : de quoi voir une attaque ou un accès tenté sans droit.

Ni jeton, ni numéro de téléphone, ni adresse IP en clair : l'adresse est remplacée par une
empreinte, la même d'une ligne à l'autre pour un même visiteur.
"""

import logging

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.securite import empreinte_adresse

logger = logging.getLogger("barachap.securite")

REFUS_NOTES = frozenset({401, 403, 413, 429})


class JournalDesRefus:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def envoyer(message: Message) -> None:
            if message["type"] == "http.response.start" and message["status"] in REFUS_NOTES:
                client = scope.get("client")
                visiteur = empreinte_adresse(client[0])[:12] if client else "inconnu"
                # %r : un chemin piégé ne peut pas fabriquer de fausses lignes.
                logger.warning(
                    "Refus %s %s %r visiteur %s",
                    message["status"],
                    scope["method"],
                    scope["path"],
                    visiteur,
                )
            await send(message)

        await self.app(scope, receive, envoyer)
