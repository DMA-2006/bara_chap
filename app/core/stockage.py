"""Stockage des fichiers, hors de la base.

Pour l'instant sur le disque du serveur. Un stockage de type S3 pourra remplacer
StockageLocal sans toucher au reste du code.
"""

import uuid
from pathlib import Path
from typing import Annotated, Protocol

from fastapi import Depends

from app.core.config import get_settings


class Stockage(Protocol):
    def ecrire(self, cle: str, contenu: bytes) -> None: ...

    def lire(self, cle: str) -> bytes: ...

    def supprimer(self, cle: str) -> None: ...


class StockageLocal:
    def __init__(self, racine: Path) -> None:
        self.racine = racine.resolve()

    def _chemin(self, cle: str) -> Path:
        chemin = (self.racine / cle).resolve()
        if not chemin.is_relative_to(self.racine):
            raise ValueError("Clé de fichier hors du dossier de stockage")
        return chemin

    def ecrire(self, cle: str, contenu: bytes) -> None:
        chemin = self._chemin(cle)
        chemin.parent.mkdir(parents=True, exist_ok=True)
        # « x » : un fichier existant n'est jamais écrasé.
        with chemin.open("xb") as fichier:
            fichier.write(contenu)

    def lire(self, cle: str) -> bytes:
        return self._chemin(cle).read_bytes()

    def supprimer(self, cle: str) -> None:
        self._chemin(cle).unlink(missing_ok=True)


def nouvelle_cle(dossier: str, extension: str) -> str:
    # Le nom envoyé par l'utilisateur n'est jamais repris.
    return f"{dossier}/{uuid.uuid4().hex}.{extension}"


def get_stockage() -> Stockage:
    return StockageLocal(get_settings().dossier_stockage)


ServiceStockage = Annotated[Stockage, Depends(get_stockage)]
