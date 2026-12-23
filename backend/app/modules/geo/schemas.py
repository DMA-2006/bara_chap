from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field

from app.modules.referentiel import Commune

Latitude = Annotated[float, Field(ge=-90, le=90, allow_inf_nan=False)]
Longitude = Annotated[float, Field(ge=-180, le=180, allow_inf_nan=False)]


class CommuneProche(BaseModel):
    commune: Commune
    libelle: str = Field(examples=["Cocody"])
    ville: str | None = Field(
        description="« Abidjan » pour les communes du district, null ailleurs",
        examples=["Abidjan"],
    )
    distance_km: float = Field(description="Jusqu'au centre de la commune, 1 décimale")
    dans_le_pays: bool


class PositionApprox(BaseModel):
    """Position publique : arrondie, ou centre de la commune."""

    latitude: float
    longitude: float


class NouvellePosition(BaseModel):
    model_config = ConfigDict(extra="forbid")

    latitude: Latitude
    longitude: Longitude
    precision_m: Annotated[int, Field(ge=0, le=100_000)] | None = Field(
        default=None, description="Précision annoncée par le téléphone, en mètres"
    )
