"""Limite le nombre de requêtes par visiteur : contre le martèlement et les essais en série.

Les compteurs sont en mémoire : chaque processus de l'API a les siens, et ils repartent de
zéro à son redémarrage. Les limites des codes SMS, elles, sont en base. Contre une attaque
de grande ampleur, la protection se place devant le serveur (hébergeur, serveur frontal).
"""

import math
import time
from collections.abc import Callable

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.securite import reseau_de

PREFIXE_API = "/api/v1/"
PREFIXE_CONNEXION = "/api/v1/auth/"
# La surveillance doit toujours pouvoir interroger l'état du serveur.
SANS_LIMITE = frozenset({"/api/v1/health"})


class Reserve:
    """Un seau à jetons par visiteur : une rafale permise, puis un débit régulier."""

    def __init__(
        self,
        par_minute: int,
        horloge: Callable[[], float] = time.monotonic,
        visiteurs_max: int = 50_000,
    ) -> None:
        self.capacite = par_minute
        self.par_seconde = par_minute / 60
        self.horloge = horloge
        self.visiteurs_max = visiteurs_max
        # Du visiteur le plus ancien au plus récent : (jetons restants, dernière requête).
        self._seaux: dict[str, tuple[float, float]] = {}

    def prendre(self, visiteur: str) -> int:
        """0 si la requête passe, sinon le nombre de secondes à attendre."""
        maintenant = self.horloge()
        jetons, dernier = self._seaux.pop(visiteur, (self.capacite, maintenant))
        jetons = min(self.capacite, jetons + (maintenant - dernier) * self.par_seconde)
        attente = 0
        if jetons >= 1:
            jetons -= 1
        else:
            attente = math.ceil((1 - jetons) / self.par_seconde)
        self._seaux[visiteur] = (jetons, maintenant)
        # La mémoire reste bornée même face à des adresses innombrables.
        while len(self._seaux) > self.visiteurs_max:
            del self._seaux[next(iter(self._seaux))]
        return attente


class LimiteDebit:
    def __init__(self, app: ASGIApp, par_minute: int, connexion_par_minute: int) -> None:
        self.app = app
        self.general = Reserve(par_minute)
        self.connexion = Reserve(connexion_par_minute)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        chemin = scope.get("path", "")
        if scope["type"] != "http" or not chemin.startswith(PREFIXE_API) or chemin in SANS_LIMITE:
            await self.app(scope, receive, send)
            return

        client = scope.get("client")
        visiteur = reseau_de(client[0]) if client else "inconnu"
        attente = self.general.prendre(visiteur)
        if not attente and chemin.startswith(PREFIXE_CONNEXION):
            attente = self.connexion.prendre(visiteur)
        if attente:
            reponse = JSONResponse(
                {"detail": "Trop de requêtes, patienter un instant", "code": "trop_de_requetes"},
                status_code=429,
                headers={"Retry-After": str(attente)},
            )
            await reponse(scope, receive, send)
            return
        await self.app(scope, receive, send)
