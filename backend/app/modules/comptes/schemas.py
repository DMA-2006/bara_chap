import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.types import Courriel, Telephone, texte
from app.modules.comptes.models import Role, TypeClient
from app.modules.referentiel import Commune


class _Lecture(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class _Saisie(BaseModel):
    # Un champ inattendu (par exemple « role » ou « plafond_encours ») est refusé.
    model_config = ConfigDict(extra="forbid")


class UtilisateurLu(_Lecture):
    id: uuid.UUID
    email: str
    telephone: str
    nom: str
    role: Role
    actif: bool
    cree_le: datetime


class ComptesParRole(BaseModel):
    """Combien de comptes par rôle (tous états confondus), et combien sont désactivés."""

    total: int
    par_role: dict[Role, int]
    desactives: int


class PersonnelCreation(_Saisie):
    """Comptes internes. Les clients s'inscrivent seuls, les réparateurs ont leur route."""

    email: Courriel
    telephone: Telephone
    nom: texte(120)
    role: Literal[Role.OPERATEUR, Role.ADMIN]


class UtilisateurModification(_Saisie):
    nom: texte(120) | None = None
    actif: bool | None = None


class EntrepriseCreation(_Saisie):
    nom: texte(160)
    commune: Commune
    adresse: texte(300)
    contact_facturation: texte(200)
    fonction: texte(80) | None = None


class EntrepriseModification(_Saisie):
    nom: texte(160) | None = None
    commune: Commune | None = None
    adresse: texte(300) | None = None
    contact_facturation: texte(200) | None = None


class EntrepriseModificationAdmin(EntrepriseModification):
    plafond_encours: int | None = Field(default=None, strict=True, ge=0, le=2_000_000_000)


class EntrepriseClient(_Lecture):
    """Ce que voit le client de sa propre entreprise."""

    id: uuid.UUID
    # Pour un particulier, le nom est celui de la personne.
    type_client: TypeClient
    nom: str
    commune: Commune
    adresse: str
    contact_facturation: str


class Membre(_Lecture):
    utilisateur_id: uuid.UUID
    nom: str
    telephone: str
    fonction: str | None


class EntrepriseInterne(EntrepriseClient):
    plafond_encours: int
    cree_le: datetime
    membres: list[Membre]
