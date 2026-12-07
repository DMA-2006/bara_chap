"""Stockage des fichiers, hors de la base.

Pour l'instant sur le disque du serveur. Un stockage de type S3 pourra remplacer
StockageLocal sans toucher au reste du code.
"""

import logging
import os
import uuid
from pathlib import Path
from typing import Annotated, Protocol

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from fastapi import Depends

from app.core.config import get_settings
from app.core.errors import ErreurMetier

logger = logging.getLogger(__name__)

# Les photos, pièces d'identité et preuves des réparateurs.
DOSSIER_CHIFFRE = "reparateurs/"
ENTETE = b"BCE1"  # format du fichier chiffré
TAILLE_ALEA = 12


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


class StockageChiffre:
    """Chiffre les documents des réparateurs (AES-GCM) ; le reste passe tel quel.

    L'application déchiffre à la lecture, après avoir contrôlé les droits : un disque volé ou
    une sauvegarde copiée ne livrent rien sans la clé.
    """

    def __init__(self, dessous: StockageLocal, secret: bytes) -> None:
        self.dessous = dessous
        self._chiffreur = AESGCM(secret)

    @property
    def racine(self) -> Path:
        return self.dessous.racine

    def ecrire(self, cle: str, contenu: bytes) -> None:
        if cle.startswith(DOSSIER_CHIFFRE):
            contenu = self.chiffrer(cle, contenu)
        self.dessous.ecrire(cle, contenu)

    def lire(self, cle: str) -> bytes:
        contenu = self.dessous.lire(cle)
        if not cle.startswith(DOSSIER_CHIFFRE):
            return contenu
        debut = len(ENTETE) + TAILLE_ALEA
        if contenu.startswith(ENTETE):
            try:
                alea = contenu[len(ENTETE) : debut]
                return self._chiffreur.decrypt(alea, contenu[debut:], cle.encode())
            except InvalidTag:
                pass
        # Mauvaise clé, fichier modifié ou déplacé, ou jamais chiffré.
        logger.error("Fichier illisible : %s", cle)
        raise ErreurMetier(500, "fichier_illisible", "Ce fichier ne peut pas être lu")

    def supprimer(self, cle: str) -> None:
        self.dessous.supprimer(cle)

    def chiffrer(self, cle: str, contenu: bytes) -> bytes:
        # Le nom du fichier est lié au contenu : un fichier échangé contre un autre se voit.
        alea = os.urandom(TAILLE_ALEA)
        return ENTETE + alea + self._chiffreur.encrypt(alea, contenu, cle.encode())

    def chiffrer_les_fichiers_en_clair(self) -> int:
        """Pour les documents reçus avant le chiffrement. Se relance sans risque."""
        faits = 0
        for chemin in sorted((self.racine / DOSSIER_CHIFFRE).rglob("*")):
            if not chemin.is_file() or chemin.suffix == ".tmp":
                continue
            contenu = chemin.read_bytes()
            if contenu.startswith(ENTETE):
                continue
            provisoire = chemin.with_name(chemin.name + ".tmp")
            provisoire.write_bytes(
                self.chiffrer(chemin.relative_to(self.racine).as_posix(), contenu)
            )
            # D'un seul coup : une coupure laisse l'ancien fichier ou le nouveau, entier.
            os.replace(provisoire, chemin)
            faits += 1
        return faits


def nouvelle_cle(dossier: str, extension: str) -> str:
    # Le nom envoyé par l'utilisateur n'est jamais repris.
    return f"{dossier}/{uuid.uuid4().hex}.{extension}"


def get_stockage() -> StockageChiffre:
    reglages = get_settings()
    return StockageChiffre(StockageLocal(reglages.dossier_stockage), reglages.octets_de_chiffrement)


ServiceStockage = Annotated[Stockage, Depends(get_stockage)]
