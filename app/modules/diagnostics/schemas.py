import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import texte
from app.modules.demandes.models import Urgence
from app.modules.diagnostics.models import StatutDiagnostic
from app.modules.interventions.schemas import Creneau, Lieu
from app.modules.referentiel import Commune, Metier

MENTION = "Payé avant la visite, puis déduit du devis si vous l'acceptez"


class Planification(Creneau):
    reparateur_id: uuid.UUID = Field(description="Un réparateur consulté sur cette demande")


class Annuler(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500)


class DiagnosticClient(BaseModel):
    """Ce que le client paie, qui vient et quand : rien de ce que touche le réparateur."""

    id: uuid.UUID
    demande_id: uuid.UUID
    statut: StatutDiagnostic
    prix_client: int
    paye: bool
    mention: str = MENTION
    propose_le: datetime
    creneau_debut: datetime | None
    creneau_fin: datetime | None
    realise_le: datetime | None
    reparateur_nom: str | None
    a_une_photo: bool


class DiagnosticInterne(DiagnosticClient):
    part_reparateur: int
    reparateur_id: uuid.UUID | None
    propose_par: uuid.UUID
    repondu_le: datetime | None
    planifie_par: uuid.UUID | None
    annulation_motif: str | None


class VisiteReparateur(BaseModel):
    """La visite à faire et ce qu'elle rapporte, sans rien du prix client."""

    id: uuid.UUID
    demande_id: uuid.UUID
    reference: str
    categorie: Metier
    urgence: Urgence
    commune: Commune
    statut: StatutDiagnostic
    creneau_debut: datetime | None
    creneau_fin: datetime | None
    realise_le: datetime | None
    # Vide une fois la visite faite ou abandonnée.
    lieu: Lieu | None
    # Comprise dans le prix des travaux s'ils vous sont ensuite confiés.
    montant_visite: int
