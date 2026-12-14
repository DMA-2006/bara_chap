import base64
import hashlib
import hmac
import ipaddress
import os
import secrets

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings


def nouveau_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _empreinte_secrete(valeur: str) -> str:
    cle = get_settings().secret_key.get_secret_value().encode()
    return hmac.new(cle, valeur.encode(), hashlib.sha256).hexdigest()


def empreinte_code(courriel: str, code: str) -> str:
    # Un code à 6 chiffres se devine hors ligne : l'empreinte dépend d'un secret serveur.
    return _empreinte_secrete(f"{courriel}:{code}")


def reseau_de(adresse: str) -> str:
    """Ce qu'on compte pour un visiteur.

    En IPv6, un appareil dispose d'un réseau /64 entier : c'est ce réseau qu'on compte.
    """
    try:
        ip = ipaddress.ip_address(adresse)
    except ValueError:  # pas une adresse IP (tests, serveur local)
        return adresse
    if ip.version == 6:
        if ip.ipv4_mapped:
            ip = ip.ipv4_mapped
        else:
            ip = ipaddress.ip_network((ip.packed[:8] + bytes(8), 64)).network_address
    return str(ip)


def empreinte_adresse(adresse: str) -> str:
    """Pour limiter les abus sans garder les adresses IP en base."""
    return _empreinte_secrete(f"adresse:{reseau_de(adresse)}")


# scrypt (bibliothèque standard) : lent et gourmand en mémoire, donc coûteux à deviner hors ligne.
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}
_SCRYPT_MEMOIRE = 64 * 1024 * 1024


def _scrypt(mot_de_passe: str, sel: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        mot_de_passe.encode(), salt=sel, n=n, r=r, p=p, maxmem=_SCRYPT_MEMOIRE, dklen=32
    )


def hacher_mot_de_passe(mot_de_passe: str) -> str:
    """Format : scrypt$n$r$p$sel$empreinte. Les paramètres sont gardés pour pouvoir évoluer."""
    sel = secrets.token_bytes(16)
    empreinte = _scrypt(mot_de_passe, sel, **_SCRYPT)
    encoder = base64.b64encode
    return "$".join(
        [
            "scrypt",
            *(str(_SCRYPT[cle]) for cle in "nrp"),
            encoder(sel).decode(),
            encoder(empreinte).decode(),
        ]
    )


def verifier_mot_de_passe(mot_de_passe: str, stocke: str | None) -> bool:
    """Sans mot de passe enregistré, le calcul a lieu quand même : même durée de réponse."""
    if not stocke:
        _scrypt(mot_de_passe, b"sans-compte-0000", **_SCRYPT)
        return False
    _, n, r, p, sel, empreinte = stocke.split("$")
    calcule = _scrypt(mot_de_passe, base64.b64decode(sel), int(n), int(r), int(p))
    return hmac.compare_digest(calcule, base64.b64decode(empreinte))


def nouveau_jeton() -> str:
    return secrets.token_urlsafe(32)


def empreinte_jeton(jeton: str) -> str:
    # Le jeton est long et aléatoire : SHA-256 suffit, et il n'est jamais stocké en clair.
    return hashlib.sha256(jeton.encode()).hexdigest()


def chiffrer_secret(valeur: str, contexte: str) -> bytes:
    """AES-GCM avec CLE_CHIFFREMENT. Le contexte lie le secret à son usage."""
    alea = os.urandom(12)
    chiffreur = AESGCM(get_settings().octets_de_chiffrement)
    return alea + chiffreur.encrypt(alea, valeur.encode(), contexte.encode())


def dechiffrer_secret(donnees: bytes, contexte: str) -> str:
    chiffreur = AESGCM(get_settings().octets_de_chiffrement)
    return chiffreur.decrypt(donnees[:12], donnees[12:], contexte.encode()).decode()
