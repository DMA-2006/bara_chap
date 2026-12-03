import uuid

from fastapi import APIRouter, Response, status

from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.core.pagination import Pagination
from app.core.stockage import ServiceStockage
from app.modules.auth.dependencies import Client, ClientOuInterne, Interne, ReparateurConnecte
from app.modules.diagnostics import service
from app.modules.diagnostics.schemas import (
    Annuler,
    DiagnosticClient,
    DiagnosticInterne,
    Planification,
    VisiteReparateur,
)
from app.modules.reparateurs import service as reparateurs

router = APIRouter()

DOSSIER = "/demandes/{demande_id}/diagnostics"
UN = DOSSIER + "/{diagnostic_id}"
PERSONNEL = ["diagnostic"]
MOI = ["mon compte"]


@router.post(
    DOSSIER,
    response_model=DiagnosticInterne,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Diagnostic déjà proposé"}},
    tags=PERSONNEL,
)
def proposer(demande_id: uuid.UUID, interne: Interne, db: DbSession, response: Response):
    """Propose au client une visite payante, aux montants des paramètres."""
    diagnostic, cree = service.proposer(db, demande_id, interne)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return service.vue(db, diagnostic, interne)


@router.get(DOSSIER, response_model=list[DiagnosticInterne | DiagnosticClient], tags=PERSONNEL)
def lister(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    return [service.vue(db, d, utilisateur) for d in service.lister(db, demande_id, utilisateur)]


@router.post(UN + "/accepter", response_model=DiagnosticClient, tags=PERSONNEL)
def accepter(demande_id: uuid.UUID, diagnostic_id: uuid.UUID, client: Client, db: DbSession):
    """Le client accepte le prix : il le paie avant la visite."""
    diagnostic = service.repondre(db, demande_id, diagnostic_id, client, accord=True)
    return service.vue(db, diagnostic, client)


@router.post(UN + "/refuser", response_model=DiagnosticClient, tags=PERSONNEL)
def refuser(demande_id: uuid.UUID, diagnostic_id: uuid.UUID, client: Client, db: DbSession):
    diagnostic = service.repondre(db, demande_id, diagnostic_id, client, accord=False)
    return service.vue(db, diagnostic, client)


@router.post(UN + "/planifier", response_model=DiagnosticInterne, tags=PERSONNEL)
def planifier(
    demande_id: uuid.UUID,
    diagnostic_id: uuid.UUID,
    donnees: Planification,
    interne: Interne,
    db: DbSession,
):
    """Après le paiement. Rappeler pour changer de réparateur ou de créneau."""
    diagnostic = service.planifier(db, demande_id, diagnostic_id, donnees, interne)
    return service.vue(db, diagnostic, interne)


@router.post(UN + "/realiser", response_model=DiagnosticInterne, tags=PERSONNEL)
def realiser(demande_id: uuid.UUID, diagnostic_id: uuid.UUID, interne: Interne, db: DbSession):
    diagnostic = service.realiser(db, demande_id, diagnostic_id)
    return service.vue(db, diagnostic, interne)


@router.post(UN + "/annuler", response_model=DiagnosticInterne, tags=PERSONNEL)
def annuler(
    demande_id: uuid.UUID,
    diagnostic_id: uuid.UUID,
    donnees: Annuler,
    interne: Interne,
    db: DbSession,
):
    diagnostic = service.annuler(db, demande_id, diagnostic_id, donnees.motif)
    return service.vue(db, diagnostic, interne)


@router.get(
    UN + "/photo-reparateur",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}}},
    tags=PERSONNEL,
)
def photo_du_reparateur(
    demande_id: uuid.UUID,
    diagnostic_id: uuid.UUID,
    utilisateur: ClientOuInterne,
    db: DbSession,
    stockage: ServiceStockage,
):
    """Le visage de la personne attendue, avant sa venue."""
    diagnostic = service.accessible(db, demande_id, diagnostic_id, utilisateur)
    if diagnostic.reparateur_id is None:
        raise ErreurMetier(404, "photo_introuvable", "Aucun réparateur n'est encore désigné")
    contenu = reparateurs.lire_document(
        db, stockage, diagnostic.reparateur_id, reparateurs.Document.PHOTO
    )
    return Response(
        contenu,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache"},
    )


@router.get("/moi/diagnostics", response_model=list[VisiteReparateur], tags=MOI)
def mes_visites(reparateur: ReparateurConnecte, db: DbSession, page: Pagination):
    visites = service.mes_visites(db, reparateur, page.limite, page.decalage)
    return [service.vue_visite(d) for d in visites]


@router.get("/moi/diagnostics/{diagnostic_id}", response_model=VisiteReparateur, tags=MOI)
def ma_visite(diagnostic_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return service.vue_visite(service.ma_visite(db, reparateur, diagnostic_id))


@router.post("/moi/diagnostics/{diagnostic_id}/realiser", response_model=VisiteReparateur, tags=MOI)
def realiser_ma_visite(diagnostic_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    """La visite est faite. Le compte rendu passe par le fil, puis le prix par l'offre."""
    return service.vue_visite(service.realiser_ma_visite(db, reparateur, diagnostic_id))
