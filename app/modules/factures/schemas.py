import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.modules.factures.models import StatutFacture


class LigneFacture(BaseModel):
    libelle: str
    montant: int


class RelanceLue(BaseModel):
    id: uuid.UUID
    demande_id: uuid.UUID
    numero: str
    client_nom: str
    rang: int
    telephone: str
    message: str
    montant: int
    cree_le: datetime
    # Vide : l'envoi n'a pas été confirmé, il sera retenté.
    envoyee_le: datetime | None


class FactureLue(BaseModel):
    """La même pour le client et le personnel : elle ne contient aucun coût."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    numero: str
    demande_id: uuid.UUID
    reference: str
    client_nom: str
    client_adresse: str
    client_contact: str
    lignes: list[LigneFacture]
    montant: int
    # Versé au titre de cette facture, et ce qui reste à payer.
    deja_paye: int
    reste_a_payer: int
    statut: StatutFacture
    emise_le: datetime
    echeance_le: datetime
    payee_le: datetime | None
