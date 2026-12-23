import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.modules.demandes.models import Urgence
from app.modules.referentiel import Commune, Metier


class Opportunite(BaseModel):
    """Un besoin publié, vu par un prestataire : ni client, ni adresse, ni coordonnées."""

    id: uuid.UUID
    reference: str
    metier: Metier
    # Téléphones et adresses e-mail masqués.
    description: str
    commune: Commune
    urgence: Urgence
    cree_le: datetime
    deja_interesse: bool
    distance_km: float | None = Field(
        description="De ma position (sinon du centre de ma première commune) jusqu'au besoin "
        "(position arrondie à ≈ 1 km, sinon centre de sa commune), 1 décimale"
    )


class InteretLu(BaseModel):
    demande_id: uuid.UUID
    cree_le: datetime


class InteretInterne(BaseModel):
    """Pour l'équipe : qui consulter sur la demande."""

    reparateur_id: uuid.UUID
    nom: str
    telephone: str
    metiers: list[Metier]
    communes: list[Commune]
    disponible: bool
    a_photo: bool
    # Validé et actif : il peut être consulté.
    en_regle: bool
    deja_consulte: bool
    cree_le: datetime
