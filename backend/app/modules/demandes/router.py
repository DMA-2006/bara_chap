import uuid

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Admin, Client, ClientOuInterne, Interne
from app.modules.comptes.capacites import est_interne
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import service
from app.modules.demandes.models import Demande, Statut
from app.modules.demandes.schemas import (
    AjustementAnnulation,
    Annulation,
    AnnulationClient,
    AnnulationInterne,
    DemandeClient,
    DemandeCreation,
    DemandeInterne,
    LigneJournal,
    Localisation,
    LocalisationLue,
)
from app.modules.devis import effets as devis
from app.modules.notifications.dependencies import notifier_apres_la_reponse

router = APIRouter(prefix="/demandes", tags=["demandes"])

VueDemande = DemandeInterne | DemandeClient


def vues(db: Session, demandes: list[Demande], utilisateur: Utilisateur) -> list[VueDemande]:
    if not est_interne(utilisateur):
        return [DemandeClient.model_validate(demande) for demande in demandes]
    accords = devis.accords(db, [demande.id for demande in demandes])
    lues = []
    for demande in demandes:
        vue = DemandeInterne.model_validate(demande)
        vue.accord_client_le = accords.get(demande.id)
        lues.append(vue)
    return lues


@router.post(
    "",
    response_model=DemandeClient,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Demande déjà reçue avec cette clé"}},
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def creer(donnees: DemandeCreation, client: Client, db: DbSession, response: Response):
    demande, creee = service.creer(db, client, donnees)
    if not creee:
        response.status_code = status.HTTP_200_OK
    return demande


@router.get("", response_model=list[VueDemande])
def lister(
    utilisateur: ClientOuInterne,
    db: DbSession,
    page: Pagination,
    statut: Statut | None = None,
    les_miennes: bool = False,
):
    """Le client voit les demandes de son entreprise, le personnel les voit toutes."""
    demandes = service.lister(db, utilisateur, statut, les_miennes, page.limite, page.decalage)
    return vues(db, demandes, utilisateur)


@router.get("/{demande_id}", response_model=VueDemande)
def lire(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    demande = service.demande_accessible(db, demande_id, utilisateur)
    return vues(db, [demande], utilisateur)[0]


@router.post("/{demande_id}/prendre-en-charge", response_model=DemandeInterne)
def prendre_en_charge(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    return service.prendre_en_charge(db, demande_id, interne)


@router.post("/{demande_id}/annuler", response_model=VueDemande)
def annuler(
    demande_id: uuid.UUID,
    utilisateur: ClientOuInterne,
    db: DbSession,
    donnees: Annulation | None = None,
):
    """Avant les travaux. Le client paie des frais si un réparateur est déjà affecté."""
    motif = donnees.motif if donnees else None
    du_client = donnees.a_la_demande_du_client if donnees else None
    demande = service.annuler(db, demande_id, utilisateur, motif, du_client)
    return vues(db, [demande], utilisateur)[0]


def _vue_annulation(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur):
    annulation, solde = service.annulation(db, demande_id, utilisateur)
    champs = dict(
        demande_id=demande_id,
        montant_retenu=annulation.montant_retenu,
        reste_a_payer=solde.reste,
        a_rembourser=solde.trop_percu,
        decidee_le=annulation.decidee_le,
    )
    if not est_interne(utilisateur):
        return AnnulationClient(**champs)
    return AnnulationInterne(
        **champs,
        initiative=annulation.initiative,
        retenue_max=annulation.retenue_max,
        indemnite_reparateur=service.indemnite_accordee(db, demande_id),
        ajustement_motif=annulation.ajustement_motif,
        decidee_par=annulation.decidee_par,
    )


@router.get("/{demande_id}/annulation", response_model=AnnulationInterne | AnnulationClient)
def lire_annulation(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    return _vue_annulation(db, demande_id, utilisateur)


@router.put("/{demande_id}/annulation", response_model=AnnulationInterne)
def ajuster_annulation(
    demande_id: uuid.UUID, donnees: AjustementAnnulation, admin: Admin, db: DbSession
):
    """Ajoute les matériaux non récupérables, indemnise le réparateur ou corrige un montant."""
    service.ajuster_annulation(db, demande_id, donnees)
    return _vue_annulation(db, demande_id, admin)


@router.get("/{demande_id}/localisation", response_model=LocalisationLue)
def lire_localisation(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    return service.demande_accessible(db, demande_id, utilisateur)


@router.put("/{demande_id}/localisation", response_model=LocalisationLue)
def localiser(
    demande_id: uuid.UUID, donnees: Localisation, utilisateur: ClientOuInterne, db: DbSession
):
    """Partage du lieu et du contact sur place, avant le début des travaux."""
    return service.localiser(db, demande_id, utilisateur, donnees)


@router.get("/{demande_id}/journal", response_model=list[LigneJournal])
def journal(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    return service.journal(db, demande_id)
