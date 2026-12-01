import uuid
from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from app.core.horloge import maintenant
from app.core.types import Telephone, texte
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs.models import StatutReparateur


def _pas_dans_le_futur(valeur: date) -> date:
    if valeur > maintenant().date():
        raise ValueError("La date ne peut pas être dans le futur")
    return valeur


def _sans_doublon(valeurs: list) -> list:
    return list(dict.fromkeys(valeurs))


DatePassee = Annotated[date, AfterValidator(_pas_dans_le_futur)]
Metiers = Annotated[list[Metier], Field(min_length=1), AfterValidator(_sans_doublon)]
Communes = Annotated[list[Commune], Field(min_length=1), AfterValidator(_sans_doublon)]


class ReparateurCreation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    telephone: Telephone
    nom: texte(120)
    metiers: Metiers
    communes: Communes
    numero_paiement: Telephone
    contrat_signe_le: DatePassee | None = None
    identite_verifiee_le: DatePassee | None = None


class ReparateurModification(BaseModel):
    """Le statut se change par les routes dédiées. Le nom, par la route des utilisateurs."""

    model_config = ConfigDict(extra="forbid")

    metiers: Metiers | None = None
    communes: Communes | None = None
    numero_paiement: Telephone | None = None
    contrat_signe_le: DatePassee | None = None
    identite_verifiee_le: DatePassee | None = None


class ReparateurSoi(BaseModel):
    """Ce que voit le réparateur de sa propre fiche : ni notation, ni notes internes."""

    model_config = ConfigDict(from_attributes=True)

    metiers: list[Metier]
    communes: list[Commune]
    numero_paiement: str
    statut: StatutReparateur
    contrat_signe_le: date | None


class ReparateurInterne(ReparateurSoi):
    id: uuid.UUID
    nom: str
    telephone: str
    actif: bool
    score_interne: int | None
    identite_verifiee_le: date | None
    a_une_photo: bool
    a_une_piece_identite: bool
