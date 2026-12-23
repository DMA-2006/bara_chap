from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.core.types import Courriel, MotDePasse, Telephone, texte
from app.modules.comptes.schemas import EntrepriseCreation, UtilisateurLu

CodeDeConnexion = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")]


class DemandeCode(BaseModel):
    email: Courriel


class Message(BaseModel):
    detail: str


class VerificationCode(BaseModel):
    email: Courriel
    code: CodeDeConnexion


class Identifiants(BaseModel):
    email: Courriel
    # Pas de règle de forme ici : un ancien mot de passe doit pouvoir encore servir.
    mot_de_passe: Annotated[str, StringConstraints(min_length=1, max_length=128)]


class Reinitialisation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: Courriel
    code: CodeDeConnexion
    mot_de_passe: MotDePasse


class Connexion(BaseModel):
    inscription_requise: bool = False
    jeton: str
    utilisateur: UtilisateurLu


class InscriptionRequise(BaseModel):
    inscription_requise: bool = True
    jeton_inscription: str
    # Avec Google : l'adresse vérifiée et le nom du compte Google, pour pré-remplir.
    email: str | None = None
    nom: str | None = None


class ConnexionGoogle(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # Le jeton d'identité (JWT) remis par Google Identity Services au navigateur.
    credential: Annotated[str, StringConstraints(min_length=20, max_length=4096)]


class Inscription(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jeton_inscription: texte(100)
    nom: texte(120)
    telephone: Telephone
    mot_de_passe: MotDePasse
    entreprise: EntrepriseCreation
