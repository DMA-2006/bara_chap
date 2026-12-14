import uuid
from typing import Annotated

from fastapi import APIRouter, Form, Response, UploadFile, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.core.stockage import ServiceStockage
from app.modules.auth import code_secret
from app.modules.auth.dependencies import Admin, Interne, ReparateurConnecte
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs import candidature, donnees, service
from app.modules.reparateurs.models import ObjetConsulte, StatutReparateur, TypePreuve
from app.modules.reparateurs.schemas import (
    Candidature,
    CandidatureAdmin,
    CandidatureModification,
    ConsultationLue,
    PreuveLue,
    Refus,
    ReparateurCreation,
    ReparateurInterne,
    ReparateurModification,
)
from app.modules.reparateurs.service import Document

router = APIRouter(tags=["réparateurs"])

INSCRIPTION = "/moi/inscription"
CANDIDAT = ["inscription réparateur"]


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
    # Donnée sensible : réservée à l'administrateur, et chaque ouverture est notée.
    contenu = service.lire_document(db, stockage, reparateur_id, Document.PIECE_IDENTITE)
    donnees.noter(db, admin.id, reparateur_id, ObjetConsulte.PIECE_IDENTITE)
    return _image(contenu)


@router.post("/admin/reparateurs/{reparateur_id}/valider", response_model=ReparateurInterne)
def valider(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    return service.valider(db, reparateur_id)


@router.post("/admin/reparateurs/{reparateur_id}/suspendre", response_model=ReparateurInterne)
def suspendre(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    return service.suspendre(db, reparateur_id)


@router.post("/admin/reparateurs/{reparateur_id}/refuser", response_model=ReparateurInterne)
def refuser(reparateur_id: uuid.UUID, donnees: Refus, admin: Admin, db: DbSession):
    """Le candidat lit le motif, corrige et renvoie son dossier."""
    return service.refuser(db, reparateur_id, donnees.motif)


@router.get("/admin/reparateurs/{reparateur_id}/dossier", response_model=CandidatureAdmin)
def lire_dossier(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    """Tout ce qu'il faut examiner, dont la personne à appeler."""
    dossier = candidature.vue_admin(service.trouver(db, reparateur_id))
    donnees.noter(db, admin.id, reparateur_id, ObjetConsulte.DOSSIER)
    return dossier


@router.get("/admin/reparateurs/{reparateur_id}/preuves/{preuve_id}", response_class=Response)
def voir_preuve(
    reparateur_id: uuid.UUID,
    preuve_id: uuid.UUID,
    admin: Admin,
    db: DbSession,
    stockage: ServiceStockage,
):
    contenu = candidature.lire_preuve(db, stockage, reparateur_id, preuve_id)
    donnees.noter(db, admin.id, reparateur_id, ObjetConsulte.PREUVE, preuve_id)
    return _image(contenu)


@router.get("/admin/consultations", response_model=list[ConsultationLue])
def lister_consultations(
    admin: Admin, db: DbSession, page: Pagination, reparateur_id: uuid.UUID | None = None
):
    """Qui a ouvert un dossier, une pièce d'identité ou une preuve, et quand."""
    return donnees.lister_consultations(db, reparateur_id, page.limite, page.decalage)


@router.get(INSCRIPTION, response_model=Candidature, tags=CANDIDAT)
def mon_dossier(reparateur: ReparateurConnecte, db: DbSession):
    """Où en est mon inscription, ce qui manque, pourquoi elle a été refusée."""
    return candidature.vue(service.trouver(db, reparateur.id))


@router.patch(INSCRIPTION, response_model=Candidature, tags=CANDIDAT)
def corriger_mon_dossier(
    corps: CandidatureModification, reparateur: ReparateurConnecte, db: DbSession
):
    changements = corps.model_dump(exclude_none=True, exclude={"code_secret"})
    if "numero_paiement" in changements:
        code_secret.verifier(db, reparateur, corps.code_secret)
    return candidature.vue(candidature.modifier(db, reparateur.id, changements))


@router.put(INSCRIPTION + "/photo", response_model=Candidature, tags=CANDIDAT)
def envoyer_ma_photo(
    reparateur: ReparateurConnecte, db: DbSession, stockage: ServiceStockage, fichier: UploadFile
):
    return candidature.vue(
        candidature.envoyer_document(db, stockage, reparateur.id, Document.PHOTO, fichier)
    )


@router.put(INSCRIPTION + "/piece-identite", response_model=Candidature, tags=CANDIDAT)
def envoyer_ma_piece_identite(
    reparateur: ReparateurConnecte, db: DbSession, stockage: ServiceStockage, fichier: UploadFile
):
    return candidature.vue(
        candidature.envoyer_document(db, stockage, reparateur.id, Document.PIECE_IDENTITE, fichier)
    )


@router.post(
    INSCRIPTION + "/preuves",
    response_model=PreuveLue,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Preuve déjà reçue"}},
    tags=CANDIDAT,
)
def ajouter_une_preuve(
    reparateur: ReparateurConnecte,
    db: DbSession,
    stockage: ServiceStockage,
    response: Response,
    cle_envoi: Annotated[uuid.UUID, Form()],
    type: Annotated[TypePreuve, Form()],
    fichier: UploadFile,
):
    """Photo d'un diplôme, d'une attestation ou d'un travail déjà fait."""
    preuve, creee = candidature.ajouter_preuve(
        db, stockage, reparateur.id, cle_envoi, type, fichier
    )
    if not creee:
        response.status_code = status.HTTP_200_OK
    return preuve


@router.post(
    INSCRIPTION + "/preuves/{preuve_id}/retirer", response_model=Candidature, tags=CANDIDAT
)
def retirer_une_preuve(
    preuve_id: uuid.UUID,
    reparateur: ReparateurConnecte,
    db: DbSession,
    stockage: ServiceStockage,
):
    return candidature.vue(candidature.retirer_preuve(db, stockage, reparateur.id, preuve_id))


@router.post(INSCRIPTION + "/envoyer", response_model=Candidature, tags=CANDIDAT)
def envoyer_mon_dossier(reparateur: ReparateurConnecte, db: DbSession):
    return candidature.vue(candidature.envoyer(db, reparateur.id))
