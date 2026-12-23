import time

from fastapi import APIRouter, Request, status

from app.core.config import get_settings
from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.auth import service
from app.modules.auth.connexion_google import InscriptionGoogleOuverte, connecter_avec_google
from app.modules.auth.courriel import ServiceCourriel
from app.modules.auth.dependencies import SessionCourante, UtilisateurCourant
from app.modules.auth.google import CleGoogle, verifier_jeton
from app.modules.auth.schemas import (
    Connexion,
    ConnexionGoogle,
    DemandeCode,
    Identifiants,
    Inscription,
    InscriptionRequise,
    Message,
    Reinitialisation,
    VerificationCode,
)
from app.modules.auth.sessions import revoquer_sessions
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


@router.post(
    "/google",
    response_model=Connexion | InscriptionRequise,
    responses={404: {"description": "Connexion Google non configurée (GOOGLE_CLIENT_ID)"}},
)
def connecter_avec_google_route(donnees: ConnexionGoogle, db: DbSession, cles: CleGoogle):
    """« Continuer avec Google » : connexion, ou inscription à terminer sans code e-mail.

    Le jeton d'inscription renvoyé sert à POST /auth/creer-compte, comme après un code.
    """
    client_id = get_settings().google_client_id
    if not client_id:
        raise ErreurMetier(404, "google_non_configure", "Connexion Google non disponible")
    identite = verifier_jeton(donnees.credential, client_id, cles, time.time())
    resultat = connecter_avec_google(db, identite)
    if isinstance(resultat, InscriptionGoogleOuverte):
        return InscriptionRequise(
            jeton_inscription=resultat.jeton_inscription, email=resultat.email, nom=resultat.nom
        )
    utilisateur, jeton = resultat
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


@router.post("/deconnexion-partout", status_code=status.HTTP_204_NO_CONTENT)
def deconnecter_partout(utilisateur: UtilisateurCourant, db: DbSession) -> None:
    """Ferme toutes les sessions du compte, celle-ci comprise (téléphone perdu, prêté…)."""
    revoquer_sessions(db, utilisateur.id)
    db.commit()
