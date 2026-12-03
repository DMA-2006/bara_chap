import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import texte
from app.modules.devis.marge import MONTANT_MAX
from app.modules.devis.models import StatutDevis, TypeDevis

MENTION = "Sous réserve de diagnostic sur place"


class DevisCreation(BaseModel):
    # Ni acompte ni marge : le serveur les calcule.
    model_config = ConfigDict(extra="forbid")

    offre_id: uuid.UUID
    prix_client: int = Field(strict=True, ge=1, le=MONTANT_MAX)
    objet: texte(500) | None = Field(
        default=None,
        description="Lu par le client. Obligatoire pour un devis complémentaire",
    )
    derogation_motif: texte(500) | None = Field(
        default=None, description="Administrateur seul, si la marge est sous le minimum"
    )


class Refus(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500) | None = None


class Retrait(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500)


class DevisClient(BaseModel):
    """Vue du client : son prix, sans rien du réparateur."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    demande_id: uuid.UUID
    type: TypeDevis
    statut: StatutDevis = Field(validation_alias="statut_actuel")
    objet: str | None
    prix_client: int
    acompte: int
    mention: str = MENTION
    cree_le: datetime
    expire_le: datetime
    repondu_le: datetime | None


class DevisInterne(DevisClient):
    offre_id: uuid.UUID
    reparateur_id: uuid.UUID
    reparateur_nom: str
    cout_main_oeuvre: int
    cout_materiaux: int
    cout_visite: int
    frais: int
    marge: int
    taux_marge: int = Field(description="En pour mille du prix client")
    derogation_motif: str | None
    derogation_par: uuid.UUID | None
    cree_par: uuid.UUID
    refus_motif: str | None
    retrait_motif: str | None
    retire_par: uuid.UUID | None


class Simulation(BaseModel):
    """Aide à fixer le prix client, avant d'envoyer le devis."""

    offre_id: uuid.UUID
    cout_main_oeuvre: int
    cout_materiaux: int
    # Diagnostic fait par un autre réparateur, à payer en plus. Compris dans cout_total.
    cout_visite: int
    cout_total: int
    prix_minimum: int
    prix_cible_bas: int
    prix_cible_haut: int
    # Remplis si un prix client est proposé.
    prix_client: int | None = None
    acompte: int | None = None
    frais: int | None = None
    marge: int | None = None
    taux_marge: int | None = Field(default=None, description="En pour mille du prix client")
    respecte_le_minimum: bool | None = None
    dans_la_cible: bool | None = None
