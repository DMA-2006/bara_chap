import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import texte
from app.modules.demandes.models import Urgence
from app.modules.devis.marge import MONTANT_MAX
from app.modules.echanges.schemas import PieceResume
from app.modules.offres.models import StatutOffre, TypeOffre
from app.modules.referentiel import Commune, Metier


class Consultation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reparateur_id: uuid.UUID
    description: texte(2000) = Field(
        description="Ce que le réparateur lira. Ni coordonnées du client, ni prix."
    )
    piece_ids: list[uuid.UUID] = Field(
        default=[], max_length=10, description="Fichiers du client à lui montrer"
    )


class PrixPropose(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prix_main_oeuvre: int = Field(strict=True, ge=1, le=MONTANT_MAX)
    prix_materiaux: int = Field(strict=True, ge=0, le=MONTANT_MAX)
    delai_heures: int = Field(strict=True, ge=1, le=720, description="Délai pour intervenir")


class OffreInterne(BaseModel):
    """Vue du personnel."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    demande_id: uuid.UUID
    reparateur_id: uuid.UUID
    reparateur_nom: str
    type: TypeOffre
    statut: StatutOffre
    description: str
    pieces: list[PieceResume]
    prix_main_oeuvre: int | None
    prix_materiaux: int | None
    delai_heures: int | None
    cout_total: int | None
    # Calculé avec les règles actuelles, vide tant qu'il n'y a pas de prix.
    prix_client_minimum: int | None = None
    sollicitee_le: datetime
    repondu_le: datetime | None


class OffreReparateur(BaseModel):
    """Ce qu'un réparateur voit : sa consultation et ses propres prix, rien du client."""

    id: uuid.UUID
    demande_id: uuid.UUID
    reference: str
    categorie: Metier
    urgence: Urgence
    commune: Commune
    statut: StatutOffre
    peut_repondre: bool
    # Vides dès que le réparateur n'est plus concerné.
    description: str | None
    pieces: list[PieceResume]
    prix_main_oeuvre: int | None
    prix_materiaux: int | None
    delai_heures: int | None
    sollicitee_le: datetime
    repondu_le: datetime | None
