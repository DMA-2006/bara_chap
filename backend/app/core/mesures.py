"""Mesures de santé de l'API : nombre de requêtes, erreurs, temps de réponse par route.

Gardées en mémoire, bornées : chaque processus de l'API a les siennes et elles repartent de
zéro à son redémarrage. Une route se note par son gabarit (« /demandes/{demande_id} ») et
jamais par son adresse réelle : ni identifiant ni donnée personnelle n'y entre.
"""

import math
import threading
import time
from collections import deque
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from starlette.types import ASGIApp, Message, Receive, Scope, Send

# Les derniers temps gardés, pour les percentiles.
ECHANTILLON_ROUTE = 500
ECHANTILLON_GLOBAL = 5_000
# Au-delà, les routes inconnues (adresses au hasard) sont regroupées.
ROUTES_MAX = 400
HORS_ROUTE = "(adresse inconnue)"


def percentile(valeurs: list[float], rang: float) -> float:
    """Le percentile par rang le plus proche ; 0 sans valeur."""
    if not valeurs:
        return 0.0
    tries = sorted(valeurs)
    indice = min(len(tries) - 1, max(0, math.ceil(rang / 100 * len(tries)) - 1))
    return round(tries[indice], 1)


@dataclass
class _Route:
    requetes: int = 0
    erreurs: int = 0
    durees: deque[float] = field(default_factory=lambda: deque(maxlen=ECHANTILLON_ROUTE))


@dataclass(frozen=True)
class Releve:
    route: str
    requetes: int
    erreurs: int
    p50_ms: float
    p95_ms: float


class Mesures:
    def __init__(self, horloge: Callable[[], datetime] = lambda: datetime.now(UTC)) -> None:
        self.demarre_le = horloge()
        self._verrou = threading.Lock()
        self._routes: dict[str, _Route] = {}
        self._durees: deque[float] = deque(maxlen=ECHANTILLON_GLOBAL)
        self.requetes = 0
        self.erreurs_serveur = 0
        self.refus_client = 0

    def noter(self, route: str, statut: int, duree_ms: float) -> None:
        with self._verrou:
            if route not in self._routes and len(self._routes) >= ROUTES_MAX:
                route = HORS_ROUTE
            suivi = self._routes.setdefault(route, _Route())
            suivi.requetes += 1
            suivi.durees.append(duree_ms)
            self._durees.append(duree_ms)
            self.requetes += 1
            if statut >= 500:
                suivi.erreurs += 1
                self.erreurs_serveur += 1
            elif statut >= 400:
                self.refus_client += 1

    def global_ms(self, rang: float) -> float:
        with self._verrou:
            return percentile(list(self._durees), rang)

    def releves(self) -> list[Releve]:
        with self._verrou:
            return [
                Releve(
                    route=nom,
                    requetes=r.requetes,
                    erreurs=r.erreurs,
                    p50_ms=percentile(list(r.durees), 50),
                    p95_ms=percentile(list(r.durees), 95),
                )
                for nom, r in self._routes.items()
            ]


MESURES = Mesures()


def _gabarit(scope: Scope) -> str:
    route = scope.get("route")
    chemin = getattr(route, "path", None)
    return f"{scope.get('method', '?')} {chemin}" if chemin else HORS_ROUTE


class MesureDesRequetes:
    """Note la durée et le statut de chaque requête de l'API."""

    def __init__(self, app: ASGIApp, mesures: Mesures = MESURES) -> None:
        self.app = app
        self.mesures = mesures

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        debut = time.perf_counter()
        statut = 500

        async def envoyer(message: Message) -> None:
            nonlocal statut
            if message["type"] == "http.response.start":
                statut = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, envoyer)
        finally:
            duree = (time.perf_counter() - debut) * 1000
            self.mesures.noter(_gabarit(scope), statut, duree)
