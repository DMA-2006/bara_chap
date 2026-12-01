"""Lance la même action sur plusieurs vraies connexions, au même instant."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from sqlalchemy import Engine
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier

SIMULTANEES = 8


def en_parallele(engine: Engine, action: Callable[[Session, int], object]) -> list:
    """Résultat de chaque exécution, ou code de l'erreur métier qu'elle a reçue."""
    depart = Barrier(SIMULTANEES)

    def executer(rang: int):
        with Session(engine, expire_on_commit=False) as db:
            # Connexion ouverte avant le départ : sinon son établissement, lent, décale
            # les actions et elles ne se chevauchent plus.
            db.connection()
            depart.wait(timeout=30)
            try:
                return action(db, rang)
            except ErreurMetier as erreur:
                return erreur.code

    with ThreadPoolExecutor(max_workers=SIMULTANEES) as executeur:
        return list(executeur.map(executer, range(SIMULTANEES)))
