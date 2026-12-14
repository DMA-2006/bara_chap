import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import texte
from app.modules.garantie.models import StatutRetour
from app.modules.interventions.schemas import Creneau


class Panne(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: texte(2000) = Field(description="Ce qui ne va plus depuis la réparation")


class Planification(Creneau):
    consigne: texte(2000) = Field(description="Lue par le réparateur : sans coordonnées ni prix")


class Cloture(BaseModel):
    model_config = ConfigDict(extra="forbid")

    resultat: Literal[StatutRetour.REALISE, StatutRetour.NON_HONORE, StatutRetour.REFUSE]
    motif: texte(500)


class RetourClient(BaseModel):
    id: uuid.UUID
    statut: StatutRetour
    description: str
    signale_le: datetime
    creneau_debut: datetime | None
    creneau_fin: datetime | None
    cloture_le: datetime | None
    # Rempli seulement si la panne n'est pas couverte.
    motif_refus: str | None


class RetourInterne(RetourClient):
    intervention_id: uuid.UUID
    reparateur_id: uuid.UUID
    reparateur_nom: str
    signale_par: uuid.UUID
    consigne: str | None
    planifie_par: uuid.UUID | None
    cloture_par: uuid.UUID | None
    cloture_motif: str | None
