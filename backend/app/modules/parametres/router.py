from fastapi import APIRouter

from app.core.database import DbSession
from app.modules.auth.dependencies import Admin
from app.modules.parametres import service
from app.modules.parametres.schemas import ParametreLu, ParametreModification

router = APIRouter(prefix="/admin/parametres", tags=["paramètres"])


@router.get("", response_model=list[ParametreLu])
def lister(admin: Admin, db: DbSession):
    return service.lister(db)


@router.put("/{cle}", response_model=ParametreLu)
def modifier(cle: str, donnees: ParametreModification, admin: Admin, db: DbSession):
    return service.modifier(db, cle, donnees.valeur, admin.id)
