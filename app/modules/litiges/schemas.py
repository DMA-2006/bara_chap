from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.core.types import texte
from app.modules.devis.marge import MONTANT_MAX


class Signalement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500) = Field(description="Lu par BARA'CHAP seulement")


class Decision(StrEnum):
    # T15 : les travaux n'avaient pas commencé, ils peuvent commencer.
    REPRENDRE_AVANT_TRAVAUX = "reprendre_avant_travaux"
    # T16 : travail à poursuivre ou à refaire, avec de nouvelles photos « après ».
    REPRENDRE_TRAVAUX = "reprendre_travaux"
    # T17.
    CHANGER_REPARATEUR = "changer_reparateur"
    # T18 : travail jugé acceptable.
    VALIDER = "valider"
    # T19.
    ANNULER = "annuler"


class Arbitrage(BaseModel):
    """La décision, et l'argent qu'elle implique, toujours écrit en toutes lettres."""

    model_config = ConfigDict(extra="forbid")

    decision: Decision
    motif: texte(500)
    montant_retenu_client: int | None = Field(
        default=None,
        strict=True,
        ge=0,
        le=MONTANT_MAX,
        description="« annuler » : ce que le client paie malgré l'abandon",
    )
    indemnite_reparateur: int | None = Field(
        default=None,
        strict=True,
        ge=0,
        le=MONTANT_MAX,
        description="« annuler » ou « changer_reparateur » : ce qui est dû au réparateur",
    )

    @model_validator(mode="after")
    def _les_montants_de_la_decision(self):
        if (self.montant_retenu_client is not None) != (self.decision == Decision.ANNULER):
            raise ValueError("montant_retenu_client accompagne « annuler », et rien d'autre")
        retire = self.decision in (Decision.ANNULER, Decision.CHANGER_REPARATEUR)
        if (self.indemnite_reparateur is not None) != retire:
            raise ValueError(
                "indemnite_reparateur accompagne « annuler » et « changer_reparateur » seulement"
            )
        return self
