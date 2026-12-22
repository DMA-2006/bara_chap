"""En-têtes de sécurité ajoutés à toutes les réponses.

Le HTTPS relève du serveur frontal. Quand il nous dit que la requête est arrivée en HTTPS
(uvicorn --forwarded-allow-ips), on demande au navigateur de ne plus jamais revenir en HTTP.
"""

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_TOUJOURS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
# Une réponse de l'API n'est pas une page : elle ne charge et n'exécute rien. « sandbox » :
# même ouvert directement dans le navigateur, un fichier reçu (note vocale) n'a pas d'origine.
_POLITIQUE = "default-src 'none'; frame-ancestors 'none'; sandbox"
# La documentation interactive, absente en production, charge ses scripts.
_PAGES = frozenset({"/docs", "/docs/oauth2-redirect"})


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
                if scope["path"] not in _PAGES:
                    entetes["Content-Security-Policy"] = _POLITIQUE
                if scope.get("scheme") == "https":
                    entetes["Strict-Transport-Security"] = "max-age=31536000"
                # Les réponses contiennent des données personnelles et des jetons : rien ne
                # doit rester en cache, sauf si la route en décide autrement.
                entetes.setdefault("Cache-Control", "no-store")
            await send(message)

        await self.app(scope, receive, envoyer)
