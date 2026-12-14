from fastapi import APIRouter, Request, status

from app.core.database import DbSession
from app.core.horloge import maintenant
from app.modules.auth import service
from app.modules.auth.courriel import ServiceCourriel
from app.modules.auth.dependencies import SessionCourante
from app.modules.auth.schemas import (
    Connexion,
    DemandeCode,
    Identifiants,
    Inscription,
    InscriptionRequise,
    Message,
    Reinitialisation,
    VerificationCode,
)
from app.modules.reparateurs.schemas import InscriptionReparateur

router = APIRouter(prefix="/auth", tags=["connexion"])


@router.post("/code", response_model=Message, status_code=status.HTTP_202_ACCEPTED)
def demander_code(donnees: DemandeCode, requete: Request, db: DbSession, courriel: ServiceCourriel):
    """Envoie un code par e-mail. La réponse est identique, que le compte existe ou non."""
    # Derrière un serveur frontal, uvicorn doit lui faire confiance (--forwarded-allow-ips)
    # pour que ce soit l'adresse du visiteur, et non la sienne.
    adresse = requete.client.host if requete.client else None
    service.demander_code(db, courriel, donnees.email, adresse)
    return Message(detail="Code envoyé par e-mail")


@router.post("/connexion", response_model=Connexion)
def connecter(donnees: Identifiants, db: DbSession):
    """Connexion par adresse e-mail et mot de passe."""
    utilisateur, jeton = service.connecter(db, donnees.email, donnees.mot_de_passe)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.post("/mot-de-passe", response_model=Connexion)
def reinitialiser_mot_de_passe(donnees: Reinitialisation, db: DbSession):
    """Mot de passe oublié : code reçu par e-mail (POST /auth/code), puis nouveau mot de passe."""
    utilisateur, jeton = service.reinitialiser_mot_de_passe(db, donnees)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.post("/verifier", response_model=Connexion | InscriptionRequise)
def verifier_code(donnees: VerificationCode, db: DbSession):
    """Connecte un compte existant, ou ouvre l'inscription d'une nouvelle adresse."""
    utilisateur, jeton = service.verifier_code(db, donnees.email, donnees.code)
    if utilisateur is None:
        return InscriptionRequise(jeton_inscription=jeton)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.post("/inscription", response_model=Connexion, status_code=status.HTTP_201_CREATED)
def inscrire(donnees: Inscription, db: DbSession):
    utilisateur, jeton = service.inscrire_client(db, donnees)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.post(
    "/inscription-reparateur", response_model=Connexion, status_code=status.HTTP_201_CREATED
)
def inscrire_reparateur(donnees: InscriptionReparateur, db: DbSession):
    """Candidature : il reste à envoyer les documents, puis à soumettre le dossier."""
    utilisateur, jeton = service.inscrire_reparateur(db, donnees)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.post("/deconnexion", status_code=status.HTTP_204_NO_CONTENT)
def deconnecter(session: SessionCourante, db: DbSession) -> None:
    session.revoquee_le = maintenant()
    db.commit()
