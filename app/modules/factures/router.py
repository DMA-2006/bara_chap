import uuid

from fastapi import APIRouter, Response, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Admin, ClientOuInterne
from app.modules.factures import relances, service
from app.modules.factures.models import StatutFacture
from app.modules.factures.schemas import FactureLue, RelanceLue

router = APIRouter(tags=["factures"])


@router.post(
    "/demandes/{demande_id}/facture",
    response_model=FactureLue,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Facture déjà émise"}},
)
def emettre(demande_id: uuid.UUID, admin: Admin, db: DbSession, response: Response):
    """Facture le travail validé : la somme des devis acceptés."""
    facture, creee = service.emettre(db, demande_id, admin)
    if not creee:
        response.status_code = status.HTTP_200_OK
    return service.vue(db, facture)


@router.get("/demandes/{demande_id}/facture", response_model=FactureLue)
def lire(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    return service.vue(db, service.de_la_demande(db, demande_id, utilisateur))


@router.get("/factures", response_model=list[FactureLue])
def lister(
    utilisateur: ClientOuInterne,
    db: DbSession,
    page: Pagination,
    statut: StatutFacture | None = None,
):
    """`statut=en_retard` donne les impayés."""
    factures = service.lister(db, utilisateur, statut, page.limite, page.decalage)
    return [service.vue(db, facture) for facture in factures]


@router.get("/admin/relances", response_model=list[RelanceLue])
def lister_les_relances(
    admin: Admin, db: DbSession, page: Pagination, demande_id: uuid.UUID | None = None
):
    """Les rappels envoyés par SMS pour les factures impayées, le plus récent d'abord."""
    return [
        RelanceLue(
            demande_id=facture.demande_id,
            numero=facture.numero,
            client_nom=facture.client_nom,
            **{
                nom: getattr(relance, nom)
                for nom in ("id", "rang", "telephone", "message", "montant")
            },
            cree_le=relance.cree_le,
            envoyee_le=relance.envoyee_le,
        )
        for relance, facture in relances.lister(db, demande_id, page.limite, page.decalage)
    ]
