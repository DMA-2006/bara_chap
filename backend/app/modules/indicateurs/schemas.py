from enum import StrEnum

from pydantic import BaseModel


class Famille(StrEnum):
    DEMANDE = "demande"
    RAPIDITE = "rapidite"
    QUALITE = "qualite"
    RESEAU = "reseau"
    ARGENT = "argent"


class Unite(StrEnum):
    NOMBRE = "nombre"
    # 250 = 25 %.
    POUR_MILLE = "pour_mille"
    MINUTES = "minutes"
    HEURES = "heures"
    JOURS = "jours"


class Sens(StrEnum):
    """Comment la valeur se compare à la cible, selon les mots du cahier des charges."""

    AU_MOINS = "au_moins"
    PLUS_DE = "plus_de"
    AU_PLUS = "au_plus"
    MOINS_DE = "moins_de"


class Indicateur(BaseModel):
    cle: str
    famille: Famille
    libelle: str
    unite: Unite
    # Vide s'il n'y a rien à mesurer sur le mois.
    valeur: float | None
    cible: int
    sens: Sens
    atteint: bool | None
    # Sur combien de dossiers porte la valeur : un taux sur 3 dossiers dit peu de chose.
    base: int
    # Dossiers du mois qui ne comptent pas encore (sans devis, impayés…).
    en_attente: int = 0
    # La valeur peut encore changer.
    provisoire: bool
    # Marge seulement : marge moyenne en FCFA.
    montant_moyen: int | None = None


class TableauDeBord(BaseModel):
    mois: str
    mois_en_cours: bool
    indicateurs: list[Indicateur]
