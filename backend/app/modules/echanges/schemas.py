import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.core.types import texte
from app.modules.demandes.models import Statut
from app.modules.echanges.models import Canal, Phase, TypeMessage, TypePiece
from app.modules.referentiel import Commune, Metier


class MessageCreation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cle_envoi: uuid.UUID
    contenu: texte(2000)
    # Réservés au personnel : vers quel fil écrire. Par défaut, celui du client.
    canal: Canal | None = None
    reparateur_id: uuid.UUID | None = None


class PieceResume(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: TypePiece
    type_mime: str
    taille: int
    nom: str | None = None


class PieceLue(PieceResume):
    phase: Phase
    cree_le: datetime


class MessageLu(BaseModel):
    numero: int
    id: uuid.UUID
    canal: Canal
    reparateur_id: uuid.UUID | None
    emetteur: str
    de_moi: bool
    type: TypeMessage
    contenu: str | None
    piece_jointe: PieceResume | None
    cree_le: datetime


class Fil(BaseModel):
    """Ce qu'un réparateur sait d'une demande avant d'être affecté : jamais l'adresse."""

    demande_id: uuid.UUID
    reference: str
    categorie: Metier
    commune: Commune
    statut: Statut
    dernier_numero: int
