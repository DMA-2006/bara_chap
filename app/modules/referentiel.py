"""Listes fermées du métier. Ajouter une valeur ici ne demande aucune migration."""

from enum import StrEnum


class Commune(StrEnum):
    """Communes du district d'Abidjan : rien hors d'Abidjan au lancement."""

    ABOBO = "abobo"
    ADJAME = "adjame"
    ANYAMA = "anyama"
    ATTECOUBE = "attecoube"
    BINGERVILLE = "bingerville"
    COCODY = "cocody"
    KOUMASSI = "koumassi"
    MARCORY = "marcory"
    PLATEAU = "plateau"
    PORT_BOUET = "port_bouet"
    SONGON = "songon"
    TREICHVILLE = "treichville"
    YOPOUGON = "yopougon"


# Rectangle large autour du district : il arrête les positions manifestement fausses
# (valeurs d'exemple, latitude et longitude inversées), sans tracer sa frontière exacte.
LATITUDES_ABIDJAN = (5.15, 5.70)
LONGITUDES_ABIDJAN = (-4.50, -3.65)


def dans_la_zone(latitude: float, longitude: float) -> bool:
    return (
        LATITUDES_ABIDJAN[0] <= latitude <= LATITUDES_ABIDJAN[1]
        and LONGITUDES_ABIDJAN[0] <= longitude <= LONGITUDES_ABIDJAN[1]
    )


class Metier(StrEnum):
    # Les trois métiers de départ du cahier des charges, à confirmer.
    CLIMATISATION = "climatisation"
    PLOMBERIE = "plomberie"
    ELECTRICITE = "electricite"
