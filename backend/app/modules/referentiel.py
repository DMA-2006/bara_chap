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


# Rectangle autour de la Côte d'Ivoire : il arrête les positions impossibles (valeurs
# d'exemple, latitude et longitude inversées, autre pays), sans tracer la frontière exacte.
# Un client loin d'Abidjan est accepté : c'est à l'équipe d'en tenir compte.
LATITUDES_PAYS = (4.30, 10.80)
LONGITUDES_PAYS = (-8.70, -2.40)


def dans_le_pays(latitude: float, longitude: float) -> bool:
    return (
        LATITUDES_PAYS[0] <= latitude <= LATITUDES_PAYS[1]
        and LONGITUDES_PAYS[0] <= longitude <= LONGITUDES_PAYS[1]
    )


class Metier(StrEnum):
    # Les trois métiers de départ du cahier des charges, à confirmer.
    CLIMATISATION = "climatisation"
    PLOMBERIE = "plomberie"
    ELECTRICITE = "electricite"
