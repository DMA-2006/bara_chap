"""Types partagés par les schémas et les modèles."""

import re
from enum import StrEnum
from typing import Annotated

from pydantic import AfterValidator, StringConstraints
from sqlalchemy import Enum

# Mobiles ivoiriens : 10 chiffres commençant par 01, 05 ou 07.
_MOBILE_IVOIRIEN = re.compile(r"^\+225(01|05|07)\d{8}$")


def normaliser_telephone(valeur: str) -> str:
    """Ramène un numéro au format +225XXXXXXXXXX.

    Seuls les mobiles ivoiriens sont acceptés : le numéro sert de contact (appels de l'équipe,
    paiement Mobile Money), pas à se connecter.
    """
    numero = re.sub(r"[\s.\-()]", "", valeur)
    if numero.startswith("00225"):
        numero = "+" + numero[2:]
    elif not numero.startswith("+"):
        numero = "+225" + numero
    if not _MOBILE_IVOIRIEN.fullmatch(numero):
        raise ValueError("Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00")
    return numero


Telephone = Annotated[str, AfterValidator(normaliser_telephone)]

# Partie locale : caractères usuels, sans espace ni saut de ligne (aucune injection d'en-tête).
# Domaine : au moins un point, des libellés alphanumériques. Pas d'adresse internationalisée.
_COURRIEL = re.compile(
    r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$"
)


def normaliser_courriel(valeur: str) -> str:
    """Minuscules, sans espaces autour : « Awa@Exemple.CI » et « awa@exemple.ci » sont un compte."""
    adresse = valeur.strip().lower()
    if len(adresse) > 254 or not _COURRIEL.fullmatch(adresse) or ".." in adresse:
        raise ValueError("Adresse e-mail invalide, par exemple awa@exemple.ci")
    return adresse


Courriel = Annotated[str, AfterValidator(normaliser_courriel)]


def texte(longueur_max: int):
    """Chaîne obligatoirement non vide, espaces de début et de fin retirés."""
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=longueur_max)
    ]


def colonne_enum(enumeration: type[StrEnum], nom: str) -> Enum:
    """Énumération stockée en texte, protégée par une contrainte CHECK."""
    return Enum(
        enumeration,
        name=nom,
        native_enum=False,
        create_constraint=True,
        length=30,
        values_callable=lambda membres: [membre.value for membre in membres],
    )


def _mot_de_passe_solide(valeur: str) -> str:
    if not any(c.isalpha() for c in valeur) or not any(c.isdigit() for c in valeur):
        raise ValueError("Le mot de passe doit contenir au moins une lettre et un chiffre")
    return valeur


# Ni espaces retirés ni mise en forme : le mot de passe est pris tel que saisi.
MotDePasse = Annotated[
    str, StringConstraints(min_length=8, max_length=128), AfterValidator(_mot_de_passe_solide)
]
