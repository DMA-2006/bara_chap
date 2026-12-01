from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from app.core.types import Telephone, texte
from app.modules.comptes.schemas import EntrepriseCreation, UtilisateurLu

CodeSms = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{6}$")]


class DemandeCode(BaseModel):
    telephone: Telephone


class Message(BaseModel):
    detail: str


class VerificationCode(BaseModel):
    telephone: Telephone
    code: CodeSms


class Connexion(BaseModel):
    inscription_requise: bool = False
    jeton: str
    utilisateur: UtilisateurLu


class InscriptionRequise(BaseModel):
    inscription_requise: bool = True
    jeton_inscription: str


class Inscription(BaseModel):
    model_config = ConfigDict(extra="forbid")

    jeton_inscription: texte(100)
    nom: texte(120)
    entreprise: EntrepriseCreation
