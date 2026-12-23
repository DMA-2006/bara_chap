from fastapi import APIRouter, status

from app.core.database import DbSession
from app.modules.auth import reglage_courriel as service
from app.modules.auth.dependencies import Admin
from app.modules.auth.reglage_courriel import (
    EssaiCourriel,
    ReglageCourrielLu,
    ReglageCourrielSaisie,
)
from app.modules.auth.schemas import Message

router = APIRouter(prefix="/admin/courriel", tags=["envoi des e-mails"])


@router.get("", response_model=ReglageCourrielLu)
def lire(admin: Admin, db: DbSession):
    """Le compte qui envoie les e-mails. Le mot de passe n'est jamais renvoyé."""
    return service.lire(db)


@router.put("", response_model=ReglageCourrielLu)
def enregistrer(donnees: ReglageCourrielSaisie, admin: Admin, db: DbSession):
    """Vérifie la connexion au serveur, puis enregistre (mot de passe chiffré)."""
    return service.enregistrer(db, donnees, admin.id)


@router.post("/test", response_model=Message, status_code=status.HTTP_202_ACCEPTED)
def envoyer_un_essai(donnees: EssaiCourriel, admin: Admin, db: DbSession):
    service.envoyer_un_essai(db, donnees.destinataire)
    return Message(detail=f"E-mail de test envoyé à {donnees.destinataire}")
