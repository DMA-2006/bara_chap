import uuid
from datetime import datetime
from enum import StrEnum

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    model_validator,
)

from app.core.types import texte
from app.modules.demandes.models import Urgence
from app.modules.devis.marge import MONTANT_MAX
from app.modules.echanges.schemas import PieceResume
from app.modules.garantie.models import StatutRetour
from app.modules.interventions.models import EtatIntervention, ModeValidation
from app.modules.referentiel import Commune, Metier


class Creneau(BaseModel):
    """Plage prévue pour l'arrivée, avec le fuseau : 2026-12-01T09:00:00Z."""

    model_config = ConfigDict(extra="forbid")

    creneau_debut: AwareDatetime
    creneau_fin: AwareDatetime

    @model_validator(mode="after")
    def _dans_lordre(self):
        if self.creneau_fin <= self.creneau_debut:
            raise ValueError("Le créneau doit finir après son début")
        return self


class Affectation(Creneau):
    offre_id: uuid.UUID | None = Field(
        default=None, description="Seulement pour remplacer le réparateur retenu"
    )
    derogation_motif: texte(500) | None = Field(
        default=None, description="Administrateur seul, si le remplaçant coûte trop cher"
    )


class Desaffectation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500)


class ComplementSaisie(BaseModel):
    model_config = ConfigDict(extra="forbid")

    description: texte(2000) = Field(description="Ce qui diffère de la panne annoncée")
    prix_main_oeuvre: int = Field(strict=True, ge=0, le=MONTANT_MAX)
    prix_materiaux: int = Field(strict=True, ge=0, le=MONTANT_MAX)

    @model_validator(mode="after")
    def _un_montant(self):
        if self.prix_main_oeuvre + self.prix_materiaux == 0:
            raise ValueError("Un complément a un coût")
        return self


class ReponseComplement(StrEnum):
    # Le réparateur ne poursuit le travail en plus qu'une fois « accepte » (RG5).
    EN_ATTENTE = "en_attente"
    ACCEPTE = "accepte"
    REFUSE = "refuse"


class ComplementReparateur(BaseModel):
    offre_id: uuid.UUID
    description: str
    prix_main_oeuvre: int
    prix_materiaux: int
    reponse: ReponseComplement
    demande_le: datetime


class Lieu(BaseModel):
    entreprise_nom: str
    adresse: str | None
    latitude: float | None
    longitude: float | None
    contact_nom: str | None
    contact_telephone: str | None

    @computed_field(description="Ouvre l'itinéraire dans Google Maps ; vide sans position GPS")
    @property
    def lien_carte(self) -> str | None:
        if self.latitude is None or self.longitude is None:
            return None
        # Adresse publique, sans clé ni abonnement. %2C : la virgule.
        destination = f"{self.latitude:.6f}%2C{self.longitude:.6f}"
        return f"https://www.google.com/maps/dir/?api=1&destination={destination}"


class RetourReparateur(BaseModel):
    """Un retour gratuit sous garantie : la consigne de BARA'CHAP et le créneau."""

    id: uuid.UUID
    statut: StatutRetour
    consigne: str
    creneau_debut: datetime
    creneau_fin: datetime


class InterventionBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    demande_id: uuid.UUID
    etat: EtatIntervention
    creneau_debut: datetime
    creneau_fin: datetime
    debut_le: datetime | None
    fin_le: datetime | None
    validee_le: datetime | None
    fin_garantie_le: datetime | None


class InterventionReparateur(InterventionBase):
    """La mission du réparateur affecté : le lieu et ses propres prix, rien du client."""

    reference: str
    categorie: Metier
    urgence: Urgence
    commune: Commune
    description: str | None
    pieces: list[PieceResume]
    # Vide dès que la mission est validée ou retirée, sauf pendant un retour sous garantie.
    lieu: Lieu | None
    prix_main_oeuvre: int
    prix_materiaux: int
    photos_avant: list[PieceResume]
    photos_apres: list[PieceResume]
    # Reçus des matériaux.
    justificatifs: list[PieceResume]
    photos_requises: int
    complements: list[ComplementReparateur]
    retours: list[RetourReparateur]


class InterventionClient(InterventionBase):
    """Qui vient et quand, puis les preuves du travail : ni téléphone ni coût."""

    reparateur_nom: str
    a_une_photo: bool
    mode_validation: ModeValidation | None
    # Sans réponse avant cette date, le travail est réputé accepté.
    validation_auto_le: datetime | None
    photos_avant: list[PieceResume]
    photos_apres: list[PieceResume]


class InterventionInterne(InterventionClient):
    reparateur_id: uuid.UUID
    offre_id: uuid.UUID
    cout_total: int
    affectee_par: uuid.UUID
    affectee_le: datetime
    annulee_le: datetime | None
    annulation_motif: str | None
    derogation_motif: str | None
    derogation_par: uuid.UUID | None
    indemnite: int
    # Jamais pour le client : un reçu montre le prix des matériaux.
    justificatifs: list[PieceResume]
