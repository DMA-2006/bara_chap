import uuid
from datetime import date, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from app.core.horloge import maintenant
from app.core.types import Courriel, MotDePasse, Telephone, texte
from app.modules.auth.code_secret import CodeSecret
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs.models import (
    MoyenMobile,
    ObjetConsulte,
    StatutReparateur,
    TypePreuve,
)


def _pas_dans_le_futur(valeur: date) -> date:
    if valeur > maintenant().date():
        raise ValueError("La date ne peut pas être dans le futur")
    return valeur


def _sans_doublon(valeurs: list) -> list:
    return list(dict.fromkeys(valeurs))


DatePassee = Annotated[date, AfterValidator(_pas_dans_le_futur)]
Metiers = Annotated[list[Metier], Field(min_length=1), AfterValidator(_sans_doublon)]
Communes = Annotated[list[Commune], Field(min_length=1), AfterValidator(_sans_doublon)]


class ReparateurCreation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Courriel
    telephone: Telephone
    nom: texte(120)
    metiers: Metiers
    communes: Communes
    numero_paiement: Telephone
    moyen_paiement: MoyenMobile | None = None
    contrat_signe_le: DatePassee | None = None
    identite_verifiee_le: DatePassee | None = None


class ReparateurModification(BaseModel):
    """Le statut se change par les routes dédiées. Le nom, par la route des utilisateurs."""

    model_config = ConfigDict(extra="forbid")

    metiers: Metiers | None = None
    communes: Communes | None = None
    numero_paiement: Telephone | None = None
    moyen_paiement: MoyenMobile | None = None
    contrat_signe_le: DatePassee | None = None
    identite_verifiee_le: DatePassee | None = None


class InscriptionReparateur(BaseModel):
    """Ce que le candidat remplit lui-même. Le contrat et la vérification restent à l'admin."""

    model_config = ConfigDict(extra="forbid")

    jeton_inscription: texte(100)
    nom: texte(120)
    telephone: Telephone
    mot_de_passe: MotDePasse
    metiers: Metiers
    communes: Communes
    numero_paiement: Telephone
    moyen_paiement: MoyenMobile | None = None
    reference_nom: texte(120)
    reference_telephone: Telephone


class CandidatureModification(BaseModel):
    model_config = ConfigDict(extra="forbid")

    metiers: Metiers | None = None
    communes: Communes | None = None
    numero_paiement: Telephone | None = None
    moyen_paiement: MoyenMobile | None = None
    reference_nom: texte(120) | None = None
    reference_telephone: Telephone | None = None
    # Exigé pour changer le numéro de paiement, si le compte a un code secret.
    code_secret: CodeSecret | None = None


class Refus(BaseModel):
    model_config = ConfigDict(extra="forbid")

    motif: texte(500) = Field(description="Lu par le candidat : dit ce qu'il doit corriger")


class PreuveLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    type: TypePreuve
    cree_le: datetime


class Candidature(BaseModel):
    """Le dossier d'inscription, tel que le candidat le voit."""

    statut: StatutReparateur
    metiers: list[Metier]
    communes: list[Commune]
    numero_paiement: str
    moyen_paiement: MoyenMobile | None
    reference_nom: str | None
    reference_telephone: str | None
    a_une_photo: bool
    a_une_piece_identite: bool
    preuves: list[PreuveLue]
    # Ce qui empêche encore d'envoyer le dossier.
    manques: list[str]
    envoye_le: datetime | None
    motif_refus: str | None


class CandidatureAdmin(Candidature):
    id: uuid.UUID
    nom: str
    telephone: str
    inscrit_le: datetime | None
    contrat_signe_le: date | None
    identite_verifiee_le: date | None


class ConsultationLue(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    auteur_id: uuid.UUID
    auteur_nom: str
    reparateur_id: uuid.UUID
    reparateur_nom: str
    objet: ObjetConsulte
    preuve_id: uuid.UUID | None
    cree_le: datetime


class ReparateurSoi(BaseModel):
    """Ce que voit le réparateur de sa propre fiche : ni notation, ni notes internes."""

    model_config = ConfigDict(from_attributes=True)

    metiers: list[Metier]
    communes: list[Commune]
    numero_paiement: str
    moyen_paiement: MoyenMobile | None
    statut: StatutReparateur
    contrat_signe_le: date | None


class ReparateurInterne(ReparateurSoi):
    id: uuid.UUID
    nom: str
    telephone: str
    actif: bool
    score_interne: int | None
    identite_verifiee_le: date | None
    a_une_photo: bool
    a_une_piece_identite: bool
    inscrit_le: datetime | None
    envoye_le: datetime | None
