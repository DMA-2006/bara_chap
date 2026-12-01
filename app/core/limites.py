"""Refuse les requêtes trop grosses avant qu'elles ne remplissent le serveur.

Nécessaire car le corps d'un envoi de fichier est lu avant même la vérification
de la connexion. En production, le serveur frontal doit aussi poser cette limite.
"""

from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

_DETAIL = "Requête trop volumineuse"


class LimiteTailleRequete:
    def __init__(self, app: ASGIApp, maximum: int) -> None:
        self.app = app
        self.maximum = maximum

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        annonce = dict(scope["headers"]).get(b"content-length", b"")
        if annonce.isdigit() and int(annonce) > self.maximum:
            reponse = JSONResponse(
                {"detail": _DETAIL, "code": "requete_trop_grosse"}, status_code=413
            )
            await reponse(scope, receive, send)
            return

        recus = 0

        # La taille annoncée peut manquer ou mentir : on compte ce qui arrive.
        async def recevoir() -> Message:
            nonlocal recus
            message = await receive()
            if message["type"] == "http.request":
                recus += len(message.get("body", b""))
                if recus > self.maximum:
                    raise HTTPException(413, _DETAIL)
            return message

        await self.app(scope, recevoir, send)
