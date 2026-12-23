import uuid

from fastapi import APIRouter, Response, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Admin, Interne, ReparateurConnecte
from app.modules.paiements import finances, retenues, soldes
from app.modules.paiements.schemas import (
    APayer,
    Encours,
    Finances,
    ImputationLue,
    ImputationSaisie,
    MesPaiements,
    Motif,
    RetenueLue,
    Retenues,
    RetenueSaisie,
)

router = APIRouter()

ARGENT = ["finances"]
DEJA_RECU = {200: {"description": "Saisie déjà reçue avec cette clé"}}


@router.get("/demandes/{demande_id}/finances", response_model=Finances, tags=ARGENT)
def finances_du_dossier(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    """Ce que le client doit, ce qui est dû à chaque réparateur, et la marge."""
    return finances.du_dossier(db, demande_id)


@router.get("/admin/a-payer", response_model=list[APayer], tags=ARGENT)
def a_payer(admin: Admin, db: DbSession, page: Pagination):
    """Les paiements dus aux réparateurs, le plus ancien d'abord."""
    return finances.a_payer(db)[page.decalage : page.decalage + page.limite]


@router.get("/entreprises/{entreprise_id}/encours", response_model=Encours, tags=ARGENT)
def encours(entreprise_id: uuid.UUID, interne: Interne, db: DbSession):
    return finances.encours_dune_entreprise(db, entreprise_id)


@router.get("/admin/reparateurs/{reparateur_id}/retenues", response_model=Retenues, tags=ARGENT)
def lire_retenues(reparateur_id: uuid.UUID, admin: Admin, db: DbSession):
    decidees, prelevees = retenues.du_reparateur(db, reparateur_id)
    return Retenues(
        solde=soldes.solde_des_retenues(db, reparateur_id),
        retenues=[RetenueLue.model_validate(r) for r in decidees],
        imputations=[ImputationLue.model_validate(i) for i in prelevees],
    )


@router.post(
    "/admin/reparateurs/{reparateur_id}/retenues",
    response_model=RetenueLue,
    status_code=status.HTTP_201_CREATED,
    responses=DEJA_RECU,
    tags=ARGENT,
)
def creer_retenue(
    reparateur_id: uuid.UUID,
    donnees: RetenueSaisie,
    admin: Admin,
    db: DbSession,
    response: Response,
):
    """Décide d'une somme à prélever sur les prochains paiements du réparateur."""
    retenue, creee = retenues.creer(db, reparateur_id, donnees, admin)
    if not creee:
        response.status_code = status.HTTP_200_OK
    return retenue


@router.post("/admin/retenues/{retenue_id}/annuler", response_model=RetenueLue, tags=ARGENT)
def annuler_retenue(retenue_id: uuid.UUID, donnees: Motif, admin: Admin, db: DbSession):
    return retenues.annuler(db, retenue_id, donnees.motif)


@router.post(
    "/demandes/{demande_id}/imputations",
    response_model=ImputationLue,
    status_code=status.HTTP_201_CREATED,
    responses=DEJA_RECU,
    tags=ARGENT,
)
def imputer(
    demande_id: uuid.UUID,
    donnees: ImputationSaisie,
    admin: Admin,
    db: DbSession,
    response: Response,
):
    """Prélève une retenue sur la main-d'œuvre due pour ce dossier."""
    imputation, creee = retenues.imputer(db, demande_id, donnees, admin)
    if not creee:
        response.status_code = status.HTTP_200_OK
    return imputation


@router.post(
    "/demandes/{demande_id}/imputations/{imputation_id}/annuler",
    response_model=ImputationLue,
    tags=ARGENT,
)
def annuler_imputation(
    demande_id: uuid.UUID, imputation_id: uuid.UUID, admin: Admin, db: DbSession
):
    return retenues.annuler_imputation(db, demande_id, imputation_id)


@router.get("/moi/paiements", response_model=MesPaiements, tags=["mon compte"])
def mes_paiements(reparateur: ReparateurConnecte, db: DbSession, page: Pagination):
    """Suivi de mes paiements : reçus, attendus et retenus."""
    return finances.mes_paiements(db, reparateur, page.limite, page.decalage)
