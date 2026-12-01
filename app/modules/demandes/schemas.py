import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.types import texte
from app.modules.demandes.models import Initiative, Statut, Urgence
from app.modules.referentiel import Commune, Metier

# Un contact sur place peut avoir un fixe : on n'exige pas un mobile.
TelephoneContact = Annotated[
    str, StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9][0-9 .\-]{6,18}[0-9]$")
]


class DemandeCreation(BaseModel):
    # Ni entreprise ni statut ici : le serveur les fixe.
    model_config = ConfigDict(extra="forbid")

    cle_envoi: uuid.UUID
    categorie: Metier
    urgence: Urgence = Urgence.NORMALE
    description: texte(2000)
    # Par défaut, la commune de l'entreprise.
    commune: Commune | None = None


class Annulation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500) | None = None
    a_la_demande_du_client: bool | None = Field(
        default=None,
        description="Personnel seulement, obligatoire une fois le réparateur affecté",
    )


class AjustementAnnulation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    montant_retenu_client: int = Field(strict=True, ge=0, le=100_000_000)
    indemnite_reparateur: int | None = Field(default=None, strict=True, ge=0, le=100_000_000)
    motif: texte(500)


class AnnulationClient(BaseModel):
    """Ce que le client doit encore, ou ce qui lui revient. Aucun détail des coûts."""

    demande_id: uuid.UUID
    montant_retenu: int
    reste_a_payer: int
    a_rembourser: int
    decidee_le: datetime


class AnnulationInterne(AnnulationClient):
    initiative: Initiative
    retenue_max: int
    indemnite_reparateur: int
    ajustement_motif: str | None
    decidee_par: uuid.UUID


class Localisation(BaseModel):
    """Où intervenir : une position ou une adresse, et la personne à demander."""

    model_config = ConfigDict(extra="forbid")

    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    adresse: texte(300) | None = None
    contact_nom: texte(120)
    contact_telephone: TelephoneContact

    @model_validator(mode="after")
    def _un_lieu(self):
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("La latitude et la longitude vont ensemble")
        if self.latitude is None and self.adresse is None:
            raise ValueError("Une position ou une adresse est nécessaire")
        return self


class LocalisationLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    commune: Commune
    latitude: float | None
    longitude: float | None
    adresse: str | None
    contact_nom: str | None
    contact_telephone: str | None


class DemandeClient(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reference: str
    categorie: Metier
    urgence: Urgence
    description: str
    statut: Statut
    commune: Commune
    cree_le: datetime


class DemandeInterne(DemandeClient):
    entreprise_id: uuid.UUID
    entreprise_nom: str
    cree_par: uuid.UUID
    operateur_id: uuid.UUID | None
    latitude: float | None
    longitude: float | None
    adresse: str | None
    contact_nom: str | None
    contact_telephone: str | None
    # Rempli quand le client a accepté un devis : l'acompte est alors attendu.
    accord_client_le: datetime | None = None


class LigneJournal(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ancien_statut: Statut | None
    nouveau_statut: Statut
    auteur_id: uuid.UUID | None
    motif: str | None
    cree_le: datetime
