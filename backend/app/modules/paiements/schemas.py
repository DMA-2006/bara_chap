import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.core.types import texte
from app.modules.devis.marge import MONTANT_MAX
from app.modules.paiements.models import (
    OBJETS_AU_REPARATEUR,
    Moyen,
    Objet,
    Sens,
    StatutPaiement,
)
from app.modules.reparateurs.models import MoyenMobile

# En majuscules : « abc123 » et « ABC123 » sont le même paiement.
Reference = Annotated[
    str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=3, max_length=80)
]
Montant = Annotated[int, Field(strict=True, ge=1, le=MONTANT_MAX)]


class _Saisie(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PaiementSaisie(_Saisie):
    objet: Objet
    montant: Montant
    moyen: Moyen
    reference_externe: Reference = Field(description="Numéro de transaction ou de reçu")
    frais: int = Field(default=0, strict=True, ge=0, le=MONTANT_MAX)
    reparateur_id: uuid.UUID | None = Field(
        default=None, description="Pour « materiaux » et « main_oeuvre » seulement"
    )
    justificatif_id: uuid.UUID | None = Field(
        default=None, description="Photo du reçu, pour « materiaux » seulement"
    )

    @model_validator(mode="after")
    def _selon_lobjet(self):
        if (self.reparateur_id is not None) != (self.objet in OBJETS_AU_REPARATEUR):
            raise ValueError("reparateur_id accompagne « materiaux » et « main_oeuvre » seulement")
        if (self.justificatif_id is not None) != (self.objet == Objet.MATERIAUX):
            raise ValueError("justificatif_id accompagne « materiaux », et rien d'autre")
        return self


class Motif(_Saisie):
    motif: texte(500)


class PaiementClient(BaseModel):
    """Ce que le client voit : ses versements et ses remboursements."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    objet: Objet
    montant: int
    moyen: Moyen
    reference_externe: str
    cree_le: datetime


class PaiementInterne(PaiementClient):
    sens: Sens
    statut: StatutPaiement
    frais: int
    reparateur_id: uuid.UUID | None
    justificatif_id: uuid.UUID | None
    enregistre_par: uuid.UUID
    annule_le: datetime | None
    annule_par: uuid.UUID | None
    annulation_motif: str | None


# Retenues


class RetenueSaisie(_Saisie):
    cle_envoi: uuid.UUID
    demande_id: uuid.UUID
    montant: Montant
    motif: texte(500) = Field(description="Le réparateur le lit")


class ImputationSaisie(_Saisie):
    cle_envoi: uuid.UUID
    reparateur_id: uuid.UUID
    montant: Montant


class RetenueLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reparateur_id: uuid.UUID
    demande_id: uuid.UUID
    montant: int
    motif: str
    cree_par: uuid.UUID
    cree_le: datetime
    annulee_le: datetime | None
    annulation_motif: str | None


class ImputationLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    reparateur_id: uuid.UUID
    demande_id: uuid.UUID
    montant: int
    cree_par: uuid.UUID
    cree_le: datetime
    annulee_le: datetime | None


class Retenues(BaseModel):
    # Décidées et pas encore prélevées.
    solde: int
    retenues: list[RetenueLue]
    imputations: list[ImputationLue]


# Synthèses


class SoldeClientLu(BaseModel):
    du: int
    encaisse: int
    rembourse: int
    reste: int
    trop_percu: int


class SoldeReparateurLu(BaseModel):
    reparateur_id: uuid.UUID
    reparateur_nom: str
    numero_paiement: str
    moyen_paiement: MoyenMobile | None
    du: int
    paye: int
    retenu: int
    reste: int
    trop_verse: int
    materiaux_exigibles: int
    main_oeuvre_exigible: int


class Finances(BaseModel):
    """L'argent d'un dossier. La marge se calcule, elle ne se saisit pas."""

    client: SoldeClientLu
    reparateurs: list[SoldeReparateurLu]
    frais_de_paiement: int
    marge: int


class APayer(BaseModel):
    demande_id: uuid.UUID
    reference: str
    reparateur_id: uuid.UUID
    reparateur_nom: str
    numero_paiement: str
    moyen_paiement: MoyenMobile | None
    montant: int
    exigible_depuis: datetime
    a_payer_avant: datetime
    en_retard: bool


class Encours(BaseModel):
    entreprise_id: uuid.UUID
    encours: int
    plafond_encours: int
    # Une facture impayée trop ancienne empêche toute nouvelle demande (RG11).
    nouvelles_demandes_bloquees: bool


# Côté réparateur : ses propres sommes, rien de ce que paie le client.


class MonPaiement(BaseModel):
    id: uuid.UUID
    demande_id: uuid.UUID
    reference: str
    objet: Objet
    montant: int
    moyen: Moyen
    reference_externe: str
    cree_le: datetime


class AMeVerser(BaseModel):
    demande_id: uuid.UUID
    reference: str
    du: int
    paye: int
    retenu: int
    reste: int


class MaRetenue(BaseModel):
    reference: str
    montant: int
    motif: str
    cree_le: datetime


class MesPaiements(BaseModel):
    a_recevoir: list[AMeVerser]
    paiements: list[MonPaiement]
    retenues: list[MaRetenue]
    solde_retenues: int
