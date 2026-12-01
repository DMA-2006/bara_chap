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

    Seuls les mobiles ivoiriens sont acceptés : cela évite aussi qu'on fasse envoyer
    des SMS payants vers des numéros étrangers surtaxés.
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
