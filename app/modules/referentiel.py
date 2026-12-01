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


class Metier(StrEnum):
    # Les trois métiers de départ du cahier des charges, à confirmer.
    CLIMATISATION = "climatisation"
    PLOMBERIE = "plomberie"
    ELECTRICITE = "electricite"
