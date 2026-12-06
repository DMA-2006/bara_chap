import hashlib
import hmac
import ipaddress
import secrets

from app.core.config import get_settings


def nouveau_code_sms() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _empreinte_secrete(valeur: str) -> str:
    cle = get_settings().secret_key.get_secret_value().encode()
    return hmac.new(cle, valeur.encode(), hashlib.sha256).hexdigest()


def empreinte_code(telephone: str, code: str) -> str:
    # Un code à 6 chiffres se devine hors ligne : l'empreinte dépend d'un secret serveur.
    return _empreinte_secrete(f"{telephone}:{code}")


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


def nouveau_jeton() -> str:
    return secrets.token_urlsafe(32)


def empreinte_jeton(jeton: str) -> str:
    # Le jeton est long et aléatoire : SHA-256 suffit, et il n'est jamais stocké en clair.
    return hashlib.sha256(jeton.encode()).hexdigest()
