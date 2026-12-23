"""Inscription unifiée (particulier ou entreprise ; client et/ou prestataire) et mon compte."""

from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator

from app.core.types import MotDePasse, Telephone, texte
from app.modules.auth.code_secret import CodeSecret
from app.modules.comptes.models import TypeClient
from app.modules.referentiel import Commune
from app.modules.reparateurs.models import MoyenMobile
from app.modules.reparateurs.schemas import Communes, Metiers


class _Saisie(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CapaciteClient(_Saisie):
    """Ce qu'il faut pour être client : où intervenir, et pour une entreprise, son nom."""

    commune: Commune
    # Quartier, rue ou repère : là où viennent les prestataires.
    adresse: texte(300) | None = None
    nom_entreprise: texte(160) | None = None
    # Facultatif : sinon la personne elle-même (nom et adresse e-mail).
    contact_facturation: texte(200) | None = None


class CapacitePrestataire(_Saisie):
    metiers: Metiers | None = None
    # Par défaut : la commune indiquée.
    communes: Communes | None = None
    # Par défaut : le téléphone du compte.
    numero_paiement: Telephone | None = None
    moyen_paiement: MoyenMobile | None = None
    # Personne qui recommande le prestataire (facultatif ici, demandé pour l'examen).
    reference_nom: texte(120) | None = None
    reference_telephone: Telephone | None = None


class CreationCompte(CapaciteClient, CapacitePrestataire):
    jeton_inscription: texte(100)
    type_compte: TypeClient
    nom: texte(120)
    telephone: Telephone
    mot_de_passe: MotDePasse
    code_secret: CodeSecret
    # « Je veux trouver des prestataires » / « proposer mes services » : au moins un.
    client: bool = False
    prestataire: bool = False

    @model_validator(mode="after")
    def _coherence(self) -> Self:
        if not (self.client or self.prestataire):
            raise ValueError(
                "Choisissez au moins une option : trouver des prestataires ou proposer vos services"
            )
        if self.client and self.adresse is None:
            raise ValueError("Indiquez votre quartier ou un repère (adresse)")
        if self.type_compte == TypeClient.ENTREPRISE and self.client and not self.nom_entreprise:
            raise ValueError("Indiquez le nom de l'entreprise (nom_entreprise)")
        if self.prestataire and not self.metiers:
            raise ValueError("Choisissez au moins un service (metiers)")
        return self


class DevenirClient(CapaciteClient):
    # Par défaut : le type choisi à l'inscription, sinon « particulier ».
    type_client: TypeClient | None = None
    adresse: texte(300)


class DevenirPrestataire(CapacitePrestataire):
    metiers: Metiers
    communes: Communes


class ProfilModification(_Saisie):
    nom: texte(120) | None = None
    telephone: Telephone | None = None


class NouveauCodeSecret(_Saisie):
    # Pris tel que saisi, comme à la connexion.
    mot_de_passe: Annotated[str, StringConstraints(min_length=1, max_length=128)]
    code_secret: CodeSecret


class ChangementMotDePasse(_Saisie):
    # Absent seulement pour un compte qui n'a pas encore de mot de passe (ouvert avec Google).
    ancien: Annotated[str, StringConstraints(min_length=1, max_length=128)] | None = None
    nouveau: MotDePasse


class NouveauNumeroPaiement(_Saisie):
    numero_paiement: Telephone
    moyen_paiement: MoyenMobile | None = None
    code_secret: CodeSecret | None = None
