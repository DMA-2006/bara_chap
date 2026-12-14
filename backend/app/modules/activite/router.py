from fastapi import APIRouter

from app.core.database import DbSession
from app.modules.activite import service
from app.modules.activite.schemas import ActiviteEquipe, MonActivite
from app.modules.auth.dependencies import Interne, UtilisateurCourant

router = APIRouter(tags=["tableaux de bord"])


@router.get("/moi/activite", response_model=MonActivite)
def mon_activite(utilisateur: UtilisateurCourant, db: DbSession):
    """Six derniers mois : demandes et dépenses (client), missions et gains (prestataire)."""
    return service.mon_activite(db, utilisateur)


@router.get("/admin/activite", response_model=ActiviteEquipe)
def activite_equipe(interne: Interne, db: DbSession):
    """Six derniers mois de la plateforme, et ce qui attend l'équipe."""
    return service.activite_equipe(db)
