import uuid

from fastapi import APIRouter, Response, UploadFile, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.core.stockage import ServiceStockage
from app.modules.auth.dependencies import Admin, Interne
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs import service
from app.modules.reparateurs.models import StatutReparateur
from app.modules.reparateurs.schemas import (
    ReparateurCreation,
    ReparateurInterne,
    ReparateurModification,
)
from app.modules.reparateurs.service import Document

router = APIRouter(tags=["réparateurs"])


@router.get("/reparateurs", response_model=list[ReparateurInterne])
def lister(
    interne: Interne,
    db: DbSession,
    page: Pagination,
    statut: StatutReparateur | None = None,
    metier: Metier | None = None,
    commune: Commune | None = None,
):
    return service.lister(db, statut, metier, commune, page.limite, page.decalage)


@router.get("/reparateurs/{reparateur_id}", response_model=ReparateurInterne)
def lire(reparateur_id: uuid.UUID, interne: Interne, db: DbSession):
    return service.trouver(db, reparateur_id)


@router.post(
    "/admin/reparateurs",
    response_model=ReparateurInterne,
    status_code=status.HTTP_201_CREATED,
)
def creer(donnees: ReparateurCreation, admin: Admin, db: DbSession):
    return service.creer(db, donnees)


@router.patch("/admin/reparateurs/{reparateur_id}", response_model=ReparateurInterne)
def modifier(
    reparateur_id: uuid.UUID, donnees: ReparateurModification, admin: Admin, db: DbSession
):
    return service.modifier(db, reparateur_id, donnees.model_dump(exclude_none=True))


def _image(contenu: bytes) -> Response:
    return Response(
        contenu,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"},
    )


@router.put("/admin/reparateurs/{reparateur_id}/photo", response_model=ReparateurInterne)
def envoyer_photo(
    reparateur_id: uuid.UUID,
    admin: Admin,
    db: DbSession,
    stockage: ServiceStockage,
    fichier: UploadFile,
):
    return service.enregistrer_document(db, stockage, reparateur_id, Document.PHOTO, fichier)


@router.put("/admin/reparateurs/{reparateur_id}/piece-identite", response_model=ReparateurInterne)
def envoyer_piece_identite(
    reparateur_id: uuid.UUID,
    admin: Admin,
    db: DbSession,
    stockage: ServiceStockage,
    fichier: UploadFile,
):
    return service.enregistrer_document(
        db, stockage, reparateur_id, Document.PIECE_IDENTITE, fichier
    )


@router.get("/reparateurs/{reparateur_id}/photo", response_class=Response)
def voir_photo(
    reparateur_id: uuid.UUID, interne: Interne, db: DbSession, stockage: ServiceStockage
):
    return _image(service.lire_document(db, stockage, reparateur_id, Document.PHOTO))


@router.get("/admin/reparateurs/{reparateur_id}/piece-identite", response_class=Response)
def voir_piece_identite(
    reparateur_id: uuid.UUID, admin: Admin, db: DbSession, stockage: ServiceStockage
):
    # Donnée sensible : réservée à l'administrateur.
    return _image(service.lire_document(db, stockage, reparateur_id, Document.PIECE_IDENTITE))


@router.post("/admin/reparateurs/{reparateur_id}/valider", response_model=ReparateurInterne)
def valider(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    return service.valider(db, reparateur_id)


@router.post("/admin/reparateurs/{reparateur_id}/suspendre", response_model=ReparateurInterne)
def suspendre(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    return service.suspendre(db, reparateur_id)
