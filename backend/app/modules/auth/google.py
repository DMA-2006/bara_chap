"""Vérification du jeton d'identité (ID token) remis par « Continuer avec Google ».

Le navigateur reçoit de Google un JWT signé (RS256). Rien de ce qu'il contient n'est cru avant
d'avoir vérifié, ici, sur le serveur : la signature avec les clés publiques de Google, l'émetteur,
le destinataire (notre identifiant OAuth), l'expiration et l'adresse vérifiée par Google.

Les clés publiques sont téléchargées puis gardées en mémoire le temps indiqué par Google
(Cache-Control). Une clé inconnue déclenche un nouveau téléchargement, au plus toutes les
quelques minutes : un faux jeton ne peut pas faire marteler Google.
"""

import base64
import binascii
import json
import logging
import re
import threading
import time
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from typing import Annotated, Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.padding import PKCS1v15
from cryptography.hazmat.primitives.asymmetric.rsa import RSAPublicKey, RSAPublicNumbers
from cryptography.hazmat.primitives.hashes import SHA256
from fastapi import Depends

from app.core.errors import ErreurMetier

logger = logging.getLogger(__name__)

URL_DES_CLES = "https://www.googleapis.com/oauth2/v3/certs"
EMETTEURS = frozenset({"accounts.google.com", "https://accounts.google.com"})
# Écart toléré entre notre horloge et celle de Google.
TOLERANCE_SECONDES = 60
DUREE_CLES_PAR_DEFAUT = 3600
DUREE_CLES_MIN, DUREE_CLES_MAX = 60, 24 * 3600
# Entre deux téléchargements provoqués par une clé inconnue.
DELAI_RAFRAICHISSEMENT = 300
TAILLE_MAX_CLES = 64 * 1024
_MAX_AGE = re.compile(r"max-age=(\d+)")

# (contenu, en-tête Cache-Control)
Telechargeur = Callable[[], tuple[bytes, str]]


def _telecharger_les_cles() -> tuple[bytes, str]:
    requete = urllib.request.Request(URL_DES_CLES, headers={"Accept": "application/json"})
    # Adresse fixe en https, jamais fournie par un visiteur.
    with urllib.request.urlopen(requete, timeout=5) as reponse:  # noqa: S310
        return reponse.read(TAILLE_MAX_CLES), reponse.headers.get("Cache-Control", "")


def jeton_refuse() -> ErreurMetier:
    return ErreurMetier(401, "jeton_google_invalide", "Connexion Google refusée, réessayez")


def _indisponible() -> ErreurMetier:
    return ErreurMetier(
        503, "google_indisponible", "Google ne répond pas, réessayez ou utilisez votre mot de passe"
    )


def _b64url(valeur: str) -> bytes:
    return base64.urlsafe_b64decode(valeur + "=" * (-len(valeur) % 4))


def _entier(valeur: str) -> int:
    return int.from_bytes(_b64url(valeur), "big")


def duree_de_cache(cache_control: str) -> int:
    trouve = _MAX_AGE.search(cache_control or "")
    duree = int(trouve.group(1)) if trouve else DUREE_CLES_PAR_DEFAUT
    return min(max(duree, DUREE_CLES_MIN), DUREE_CLES_MAX)


def lire_les_cles(contenu: bytes) -> dict[str, RSAPublicKey]:
    cles: dict[str, RSAPublicKey] = {}
    for cle in json.loads(contenu).get("keys", []):
        if cle.get("kty") != "RSA" or not isinstance(cle.get("kid"), str):
            continue
        nombres = RSAPublicNumbers(_entier(cle["e"]), _entier(cle["n"]))
        cles[cle["kid"]] = nombres.public_key()
    return cles


class ClesGoogle:
    """Les clés publiques de Google, gardées en mémoire. Partagées par toutes les requêtes."""

    def __init__(
        self,
        telecharger: Telechargeur = _telecharger_les_cles,
        horloge: Callable[[], float] = time.monotonic,
    ) -> None:
        self._telecharger = telecharger
        self._horloge = horloge
        self._verrou = threading.Lock()
        self._cles: dict[str, RSAPublicKey] = {}
        self._valables_jusqu_a = 0.0
        self._dernier_essai: float | None = None

    def _rafraichir(self, instant: float) -> None:
        self._dernier_essai = instant
        try:
            contenu, cache_control = self._telecharger()
            cles = lire_les_cles(contenu)
        except Exception:
            # Les anciennes clés, s'il y en a, restent utilisables.
            logger.exception("Clés publiques de Google indisponibles")
            return
        if cles:
            self._cles = cles
            self._valables_jusqu_a = instant + duree_de_cache(cache_control)

    def cle(self, kid: str) -> RSAPublicKey:
        with self._verrou:
            instant = self._horloge()
            recent = (
                self._dernier_essai is not None
                and instant - self._dernier_essai < DELAI_RAFRAICHISSEMENT
            )
            if not recent and (instant >= self._valables_jusqu_a or kid not in self._cles):
                self._rafraichir(instant)
            if not self._cles:
                raise _indisponible()
            cle = self._cles.get(kid)
        if cle is None:
            raise jeton_refuse()
        return cle


@dataclass(frozen=True)
class IdentiteGoogleVerifiee:
    sub: str
    email: str
    nom: str | None
    # Domaine Google Workspace (« hd »), absent pour un compte Gmail.
    domaine: str | None = None


def _charge(credential: str, cles: ClesGoogle) -> dict[str, Any]:
    """Vérifie la signature, puis renvoie le contenu du jeton."""
    parties = credential.split(".")
    if len(parties) != 3:
        raise jeton_refuse()
    try:
        entete = json.loads(_b64url(parties[0]))
        signature = _b64url(parties[2])
    except (ValueError, binascii.Error) as erreur:
        raise jeton_refuse() from erreur
    # L'algorithme est imposé : jamais celui que le jeton annonce (« none », HS256…).
    if not isinstance(entete, dict) or entete.get("alg") != "RS256":
        raise jeton_refuse()
    kid = entete.get("kid")
    if not isinstance(kid, str):
        raise jeton_refuse()
    try:
        cles.cle(kid).verify(signature, f"{parties[0]}.{parties[1]}".encode(), PKCS1v15(), SHA256())
        charge = json.loads(_b64url(parties[1]))
    except (InvalidSignature, ValueError, binascii.Error) as erreur:
        raise jeton_refuse() from erreur
    if not isinstance(charge, dict):
        raise jeton_refuse()
    return charge


def _nombre(valeur: object) -> float | None:
    if isinstance(valeur, bool) or not isinstance(valeur, int | float):
        return None
    return float(valeur)


def verifier_jeton(
    credential: str, client_id: str, cles: ClesGoogle, instant: float
) -> IdentiteGoogleVerifiee:
    """`instant` : secondes depuis 1970 (time.time())."""
    charge = _charge(credential, cles)
    expire, emis = _nombre(charge.get("exp")), _nombre(charge.get("iat"))
    adresse_verifiee = charge.get("email_verified") in (True, "true")
    sub, email = charge.get("sub"), charge.get("email")
    if (
        charge.get("iss") not in EMETTEURS
        or charge.get("aud") != client_id
        or expire is None
        or expire + TOLERANCE_SECONDES < instant
        or emis is None
        or emis - TOLERANCE_SECONDES > instant
        or not adresse_verifiee
        or not isinstance(sub, str)
        or not sub
        or len(sub) > 255
        or not isinstance(email, str)
    ):
        raise jeton_refuse()
    nom = charge.get("name")
    nom = nom.strip()[:120] if isinstance(nom, str) else ""
    domaine = charge.get("hd")
    return IdentiteGoogleVerifiee(
        sub=sub,
        email=email,
        nom=nom or None,
        domaine=domaine if isinstance(domaine, str) and domaine else None,
    )


_cles_partagees = ClesGoogle()


def get_cles_google() -> ClesGoogle:
    return _cles_partagees


CleGoogle = Annotated[ClesGoogle, Depends(get_cles_google)]
