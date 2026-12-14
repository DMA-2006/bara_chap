from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ParametreLu(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cle: str
    valeur: int
    description: str
    modifie_le: datetime | None


class ParametreModification(BaseModel):
    # Entier strict : « 300000.5 » ou « true » sont refusés. Borne d'une colonne entière.
    valeur: int = Field(strict=True, ge=0, le=2_000_000_000)
