"""En-têtes de sécurité ajoutés à toutes les réponses.

Le HTTPS et son en-tête HSTS relèvent du serveur frontal.
"""

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_TOUJOURS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}


class EnTetesDeSecurite:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def envoyer(message: Message) -> None:
            if message["type"] == "http.response.start":
                entetes = MutableHeaders(scope=message)
                for nom, valeur in _TOUJOURS.items():
                    entetes[nom] = valeur
                # Les réponses contiennent des données personnelles et des jetons : rien ne
                # doit rester en cache, sauf si la route en décide autrement.
                entetes.setdefault("Cache-Control", "no-store")
            await send(message)

        await self.app(scope, receive, envoyer)
