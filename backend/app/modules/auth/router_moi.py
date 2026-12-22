"""Inscription unifiée, capacités (client, prestataire), profil, photo et code secret."""

import uuid

from fastapi import APIRouter, Response, UploadFile, status

from app.core.database import DbSession
from app.core.stockage import ServiceStockage
from app.modules.auth import code_secret, mon_compte, mot_de_passe
from app.modules.auth.dependencies import (
    Public,
    ReparateurConnecte,
    SessionCourante,
    UtilisateurCourant,
)
from app.modules.auth.schemas import Connexion
from app.modules.auth.schemas_moi import (
    ChangementMotDePasse,
    CreationCompte,
    DevenirClient,
    DevenirPrestataire,
    NouveauCodeSecret,
    NouveauNumeroPaiement,
    ProfilModification,
)
from app.modules.comptes.schemas import EntrepriseClient, UtilisateurLu
from app.modules.reparateurs.schemas import ReparateurSoi

router = APIRouter(tags=["mon compte"])


@router.post(
    "/auth/creer-compte",
    response_model=Connexion,
    status_code=status.HTTP_201_CREATED,
    tags=["connexion"],
)
def creer_compte(donnees: CreationCompte, db: DbSession):
    """Inscription : particulier ou entreprise, client et/ou prestataire.

    Après POST /auth/code puis POST /auth/verifier (qui donne le jeton_inscription).
    """
    utilisateur, jeton = mon_compte.creer_compte(db, donnees)
    return Connexion(jeton=jeton, utilisateur=utilisateur)


@router.patch("/moi", response_model=UtilisateurLu)
def modifier_mon_profil(
    donnees: ProfilModification, utilisateur: UtilisateurCourant, db: DbSession
):
    return mon_compte.modifier_profil(db, utilisateur, donnees.model_dump(exclude_none=True))


@router.put("/moi/photo", response_model=UtilisateurLu)
def changer_ma_photo(
    utilisateur: UtilisateurCourant, db: DbSession, stockage: ServiceStockage, fichier: UploadFile
):
    """Photo de profil (JPEG, PNG ou WebP), réécrite sans métadonnées."""
    return mon_compte.changer_photo(db, stockage, utilisateur, fichier)


@router.get("/utilisateurs/{utilisateur_id}/photo", response_class=Response)
def voir_photo(
    utilisateur_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    stockage: ServiceStockage,
):
    contenu = mon_compte.lire_photo(db, stockage, utilisateur_id)
    return Response(
        contenu,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
    )


@router.put("/moi/code-secret", status_code=status.HTTP_204_NO_CONTENT)
def changer_mon_code_secret(
    donnees: NouveauCodeSecret, utilisateur: UtilisateurCourant, db: DbSession
) -> None:
    """Choisir ou changer son code secret à 4 chiffres, avec son mot de passe."""
    code_secret.definir(db, utilisateur, donnees.mot_de_passe, donnees.code_secret)


@router.put("/moi/mot-de-passe", status_code=status.HTTP_204_NO_CONTENT)
def changer_mon_mot_de_passe(
    donnees: ChangementMotDePasse, session: SessionCourante, db: DbSession
) -> None:
    """Nouveau mot de passe, avec l'ancien. Les autres sessions du compte sont fermées.

    Sans mot de passe encore (compte ouvert avec Google) : pas d'ancien, mais une connexion
    récente est exigée (403 `reconnexion_requise` sinon).
    """
    mot_de_passe.changer(db, session, donnees.ancien, donnees.nouveau)


@router.post("/moi/client", response_model=EntrepriseClient, status_code=status.HTTP_201_CREATED)
def devenir_client(donnees: DevenirClient, utilisateur: Public, db: DbSession):
    """Un prestataire peut aussi publier des besoins."""
    return mon_compte.devenir_client(db, utilisateur, donnees)


@router.post("/moi/prestataire", response_model=ReparateurSoi, status_code=status.HTTP_201_CREATED)
def devenir_prestataire(donnees: DevenirPrestataire, utilisateur: Public, db: DbSession):
    """Un client peut aussi proposer ses services. Le dossier suit /moi/inscription."""
    return mon_compte.devenir_prestataire(db, utilisateur, donnees)


@router.put("/moi/numero-paiement", response_model=ReparateurSoi)
def changer_mon_numero_de_paiement(
    donnees: NouveauNumeroPaiement, prestataire: ReparateurConnecte, db: DbSession
):
    """Numéro Mobile Money où arrivent les gains. Code secret exigé s'il est défini."""
    return mon_compte.changer_numero_paiement(
        db, prestataire, donnees.numero_paiement, donnees.code_secret, donnees.moyen_paiement
    )
