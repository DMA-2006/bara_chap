from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, computed_field

from app.modules.parametres.service import BORNES, Cle


class ParametreLu(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    cle: str
    valeur: int
    description: str
    modifie_le: datetime | None

    # Les bornes que `modifier` impose : l'écran en fait un curseur et un message clair.
    @computed_field
    @property
    def minimum(self) -> int:
        return BORNES[Cle(self.cle)][0]

    @computed_field
    @property
    def maximum(self) -> int:
        return BORNES[Cle(self.cle)][1]


class ParametreModification(BaseModel):
    # Entier strict : « 300000.5 » ou « true » sont refusés. Borne d'une colonne entière.
    valeur: int = Field(strict=True, ge=0, le=2_000_000_000)
