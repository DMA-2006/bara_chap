import uuid
from datetime import datetime
from enum import StrEnum
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.modules.geo.schemas import PositionApprox
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs.models import StatutReparateur
from app.modules.reparateurs.schemas import Communes, Metiers


class Jour(StrEnum):
    LUN = "lun"
    MAR = "mar"
    MER = "mer"
    JEU = "jeu"
    VEN = "ven"
    SAM = "sam"
    DIM = "dim"


ORDRE_JOURS = list(Jour)
Heure = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class Plage(BaseModel):
    """Le prestataire travaille ce jour-là, de « debut » à « fin » (heure d'Abidjan)."""

    model_config = ConfigDict(extra="forbid")

    jour: Jour
    debut: Heure = Field(examples=["08:00"])
    fin: Heure = Field(examples=["18:00"])


def _horaires_coherents(plages: list[Plage]) -> list[Plage]:
    triees = sorted(plages, key=lambda p: (ORDRE_JOURS.index(p.jour), p.debut))
    for plage in triees:
        if plage.fin <= plage.debut:
            raise ValueError(f"Le {plage.jour.value}, la fin doit suivre le début")
    for avant, apres in zip(triees, triees[1:], strict=False):
        if avant.jour == apres.jour and apres.debut < avant.fin:
            raise ValueError(f"Le {avant.jour.value}, deux plages se chevauchent")
    return triees


Horaires = Annotated[list[Plage], Field(max_length=14), AfterValidator(_horaires_coherents)]
Description = Annotated[str, StringConstraints(strip_whitespace=True, max_length=600)]


class ProfilModification(BaseModel):
    """Champs absents : inchangés. Description vide ou nulle : effacée."""

    model_config = ConfigDict(extra="forbid")

    description: Description | None = None
    horaires: Horaires | None = None
    disponible: bool | None = None
    metiers: Metiers | None = None
    communes: Communes | None = None


class PhotoLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    legende: str | None
    cree_le: datetime


class PrestataireResume(BaseModel):
    """Une ligne de l'annuaire. Ni pièce d'identité, ni numéro de paiement, ni référence."""

    id: uuid.UUID
    nom: str
    metiers: list[Metier]
    communes: list[Commune]
    description: str | None = Field(description="Tronquée à 160 caractères dans la liste")
    disponible: bool
    horaires: list[Plage]
    telephone: str
    a_photo: bool
    nb_missions_terminees: int
    membre_depuis: datetime
    badges: list[str] = Field(
        description="Parmi email_confirme, photo, telephone, reference, valide"
    )
    distance_km: float | None = Field(
        description="Depuis le point lat/lng demandé, 1 décimale ; null sans lat/lng"
    )
    distance_approx: bool = Field(
        description="Vrai si le prestataire n'a pas donné de position : distance et "
        "position_approx partent du centre de sa première commune"
    )
    position_approx: PositionApprox | None = Field(
        description="Position arrondie à 3 décimales (≈ 110 m), ou centre de sa première "
        "commune ; jamais la position exacte"
    )


class PrestataireProfil(PrestataireResume):
    description: str | None = Field(description="Complète, 600 caractères au plus")
    realisations: list[PhotoLue]


class MaPosition(BaseModel):
    """Ma position de base, exacte : montrée à moi seul."""

    latitude: float
    longitude: float
    precision_m: int | None
    maj_le: datetime
    commune: Commune = Field(description="La commune dont le centre est le plus proche")
    libelle: str


class MonProfilPrestataire(PrestataireProfil):
    statut: StatutReparateur
    # Validé et compte actif : il figure dans l'annuaire.
    visible_dans_annuaire: bool
    position: MaPosition | None = Field(description="Null tant qu'il n'a pas donné sa position")
