import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.core.database import DbSession
from app.modules.auth import code_secret
from app.modules.auth.code_secret import ConfirmationParCode
from app.modules.auth.dependencies import Client, ClientOuInterne, Interne
from app.modules.comptes.capacites import est_interne
from app.modules.demandes.schemas import DemandeInterne
from app.modules.devis import service
from app.modules.devis.marge import MONTANT_MAX
from app.modules.devis.schemas import (
    DevisClient,
    DevisCreation,
    DevisInterne,
    Refus,
    Retrait,
    Simulation,
)
from app.modules.notifications.dependencies import notifier_apres_la_reponse

router = APIRouter(prefix="/demandes/{demande_id}", tags=["devis"])


@router.get("/devis/simulation", response_model=Simulation)
def simuler(
    demande_id: uuid.UUID,
    interne: Interne,
    db: DbSession,
    offre_id: uuid.UUID,
    prix_client: Annotated[int | None, Query(ge=1, le=MONTANT_MAX)] = None,
):
    """Marge, acompte et prix minimal, sans rien envoyer."""
    return service.simuler(db, demande_id, offre_id, prix_client)


@router.post(
    "/devis",
    response_model=DevisInterne,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def envoyer(demande_id: uuid.UUID, donnees: DevisCreation, interne: Interne, db: DbSession):
    return service.envoyer(db, demande_id, donnees, interne)


@router.get("/devis", response_model=list[DevisInterne | DevisClient])
def lister(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    modele = DevisInterne if est_interne(utilisateur) else DevisClient
    return [modele.model_validate(d) for d in service.lister(db, demande_id, utilisateur)]


@router.post("/devis/{devis_id}/accepter", response_model=DevisClient)
def accepter(
    demande_id: uuid.UUID,
    devis_id: uuid.UUID,
    client: Client,
    db: DbSession,
    donnees: ConfirmationParCode | None = None,
):
    """Le code secret est exigé si le client en a défini un."""
    code_secret.verifier(db, client, donnees.code_secret if donnees else None)
    return service.accepter(db, demande_id, devis_id, client)


@router.post("/devis/{devis_id}/refuser", response_model=DevisClient)
def refuser(
    demande_id: uuid.UUID,
    devis_id: uuid.UUID,
    client: Client,
    db: DbSession,
    donnees: Refus | None = None,
):
    motif = donnees.motif if donnees else None
    return service.refuser(db, demande_id, devis_id, client, motif)


@router.post("/devis/{devis_id}/retirer", response_model=DevisInterne)
def retirer(
    demande_id: uuid.UUID, devis_id: uuid.UUID, donnees: Retrait, interne: Interne, db: DbSession
):
    """Reprend un devis resté sans réponse, par exemple pour corriger une erreur."""
    return service.retirer(db, demande_id, devis_id, interne, donnees.motif)


@router.post("/relancer", response_model=DemandeInterne)
def relancer(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    return service.relancer(db, demande_id, interne)
