import uuid

from fastapi import APIRouter, Response, status

from app.core.database import DbSession
from app.modules.auth.dependencies import Admin, ClientOuInterne
from app.modules.comptes.capacites import est_interne
from app.modules.paiements import service
from app.modules.paiements.schemas import Motif, PaiementClient, PaiementInterne, PaiementSaisie

router = APIRouter(prefix="/demandes/{demande_id}/paiements", tags=["paiements"])


@router.post(
    "",
    response_model=PaiementInterne,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Paiement déjà saisi avec cette référence"}},
)
def enregistrer(
    demande_id: uuid.UUID,
    donnees: PaiementSaisie,
    admin: Admin,
    db: DbSession,
    response: Response,
):
    """Saisie d'un mouvement d'argent déjà effectué.

    `acompte` et `solde` viennent du client ; `materiaux` et `main_oeuvre` vont au
    réparateur ; `remboursement` revient au client.
    """
    paiement, cree = service.enregistrer(db, demande_id, donnees, admin)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return paiement


@router.post("/{paiement_id}/annuler", response_model=PaiementInterne)
def annuler(
    demande_id: uuid.UUID, paiement_id: uuid.UUID, donnees: Motif, admin: Admin, db: DbSession
):
    """Corrige une saisie erronée. Un dossier clôturé trop tôt revient à FACTUREE."""
    return service.annuler(db, demande_id, paiement_id, donnees.motif, admin)


@router.get("", response_model=list[PaiementInterne | PaiementClient])
def lister(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    modele = PaiementInterne if est_interne(utilisateur) else PaiementClient
    return [modele.model_validate(p) for p in service.lister(db, demande_id, utilisateur)]
