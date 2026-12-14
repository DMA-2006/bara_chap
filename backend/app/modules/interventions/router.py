import uuid
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.core.stockage import ServiceStockage
from app.modules.auth.dependencies import (
    Client,
    ClientOuInterne,
    Interne,
    ReparateurConnecte,
)
from app.modules.comptes.capacites import est_interne
from app.modules.demandes.models import Statut
from app.modules.echanges.models import Phase, PieceJointe
from app.modules.echanges.schemas import PieceLue, PieceResume
from app.modules.garantie.models import RetourGarantie, StatutRetour
from app.modules.interventions import service
from app.modules.interventions.acces import preuves_visibles_par_le_client
from app.modules.interventions.models import Intervention
from app.modules.interventions.schemas import (
    Affectation,
    ComplementReparateur,
    ComplementSaisie,
    Creneau,
    Desaffectation,
    InterventionClient,
    InterventionInterne,
    InterventionReparateur,
    Lieu,
    RetourReparateur,
)
from app.modules.notifications.dependencies import notifier_apres_la_reponse
from app.modules.offres.acces import dossier_visible
from app.modules.parametres import service as parametres
from app.modules.reparateurs import service as reparateurs

router = APIRouter()

PERSONNEL = ["interventions"]
MOI = ["mon compte"]


def _resumes(pieces: list[PieceJointe]) -> list[PieceResume]:
    return [PieceResume.model_validate(piece) for piece in pieces]


def _vue(db: Session, intervention: Intervention, interne: bool):
    """Vue du client ou du personnel."""
    visibles = interne or preuves_visibles_par_le_client(intervention)
    validation_auto = None
    if intervention.demande.statut == Statut.PREUVES_ENVOYEES and not intervention.annulee_le:
        heures = parametres.lire(db, parametres.Cle.VALIDATION_AUTO_HEURES)
        validation_auto = intervention.fin_le + timedelta(hours=heures)
    champs = dict(
        id=intervention.id,
        demande_id=intervention.demande_id,
        etat=intervention.etat,
        creneau_debut=intervention.creneau_debut,
        creneau_fin=intervention.creneau_fin,
        debut_le=intervention.debut_le,
        fin_le=intervention.fin_le,
        validee_le=intervention.validee_le,
        fin_garantie_le=intervention.fin_garantie_le,
        reparateur_nom=intervention.reparateur.nom,
        a_une_photo=intervention.reparateur.a_une_photo,
        mode_validation=intervention.mode_validation,
        validation_auto_le=validation_auto,
        photos_avant=_resumes(service.preuves(db, intervention.id, Phase.AVANT))
        if visibles
        else [],
        photos_apres=_resumes(service.preuves(db, intervention.id, Phase.APRES))
        if visibles
        else [],
    )
    if not interne:
        return InterventionClient(**champs)
    return InterventionInterne(
        **champs,
        reparateur_id=intervention.reparateur_id,
        offre_id=intervention.offre_id,
        cout_total=intervention.cout_total,
        affectee_par=intervention.affectee_par,
        affectee_le=intervention.affectee_le,
        annulee_le=intervention.annulee_le,
        annulation_motif=intervention.annulation_motif,
        derogation_motif=intervention.derogation_motif,
        derogation_par=intervention.derogation_par,
        indemnite=intervention.indemnite,
        justificatifs=_resumes(service.preuves(db, intervention.id, Phase.JUSTIFICATIF)),
    )


def _retours(db: Session, intervention: Intervention) -> list[RetourGarantie]:
    """Les retours que BARA'CHAP a planifiés avec ce réparateur."""
    requete = select(RetourGarantie).where(
        RetourGarantie.intervention_id == intervention.id,
        RetourGarantie.consigne.is_not(None),
    )
    return list(db.scalars(requete.order_by(RetourGarantie.signale_le, RetourGarantie.id)))


def vue_mission(db: Session, intervention: Intervention) -> InterventionReparateur:
    # Chaque champ est choisi ici : rien d'autre ne sort vers le réparateur.
    demande, offre = intervention.demande, intervention.offre
    retiree = intervention.annulee_le is not None
    visible = not retiree and dossier_visible(offre)
    retours = _retours(db, intervention)
    retour_a_faire = any(retour.statut == StatutRetour.PLANIFIE for retour in retours)
    lieu = None
    if not retiree and (not intervention.validee_le or retour_a_faire):
        lieu = Lieu(
            entreprise_nom=demande.entreprise_nom,
            adresse=demande.adresse,
            latitude=demande.latitude,
            longitude=demande.longitude,
            contact_nom=demande.contact_nom,
            contact_telephone=demande.contact_telephone,
        )

    def photos(phase: Phase) -> list[PieceResume]:
        return [] if retiree else _resumes(service.preuves(db, intervention.id, phase))

    return InterventionReparateur(
        id=intervention.id,
        demande_id=demande.id,
        etat=intervention.etat,
        creneau_debut=intervention.creneau_debut,
        creneau_fin=intervention.creneau_fin,
        debut_le=intervention.debut_le,
        fin_le=intervention.fin_le,
        validee_le=intervention.validee_le,
        fin_garantie_le=intervention.fin_garantie_le,
        reference=demande.reference,
        categorie=demande.categorie,
        urgence=demande.urgence,
        commune=demande.commune,
        description=offre.description if visible else None,
        pieces=_resumes(offre.pieces) if visible else [],
        lieu=lieu,
        prix_main_oeuvre=intervention.cout_main_oeuvre,
        prix_materiaux=intervention.cout_materiaux,
        photos_avant=photos(Phase.AVANT),
        photos_apres=photos(Phase.APRES),
        justificatifs=photos(Phase.JUSTIFICATIF),
        retours=[
            RetourReparateur(
                id=retour.id,
                statut=retour.statut,
                consigne=retour.consigne,
                creneau_debut=retour.creneau_debut,
                creneau_fin=retour.creneau_fin,
            )
            for retour in retours
        ],
        photos_requises=parametres.lire(db, parametres.Cle.PREUVES_PHOTOS_MIN),
        complements=[
            ComplementReparateur(
                offre_id=complement.id,
                description=complement.description,
                prix_main_oeuvre=complement.prix_main_oeuvre,
                prix_materiaux=complement.prix_materiaux,
                reponse=reponse,
                demande_le=complement.sollicitee_le,
            )
            for complement, reponse in service.complements(db, intervention)
        ],
    )


# Personnel


@router.post(
    "/demandes/{demande_id}/affecter",
    response_model=InterventionInterne,
    status_code=status.HTTP_201_CREATED,
    tags=PERSONNEL,
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def affecter(demande_id: uuid.UUID, donnees: Affectation, interne: Interne, db: DbSession):
    """Confirme le réparateur : il reçoit l'adresse, le contact et le créneau."""
    return _vue(db, service.affecter(db, demande_id, donnees, interne), interne=True)


@router.put("/demandes/{demande_id}/creneau", response_model=InterventionInterne, tags=PERSONNEL)
def changer_creneau(demande_id: uuid.UUID, donnees: Creneau, interne: Interne, db: DbSession):
    return _vue(db, service.changer_creneau(db, demande_id, donnees), interne=True)


@router.post(
    "/demandes/{demande_id}/desaffecter", response_model=InterventionInterne, tags=PERSONNEL
)
def desaffecter(demande_id: uuid.UUID, donnees: Desaffectation, interne: Interne, db: DbSession):
    """Retire la mission avant le début des travaux (désistement, absence)."""
    intervention = service.desaffecter(db, demande_id, donnees.motif, interne)
    return _vue(db, intervention, interne=True)


@router.get(
    "/demandes/{demande_id}/interventions",
    response_model=list[InterventionInterne],
    tags=PERSONNEL,
)
def lister(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    """Toutes les affectations, y compris retirées."""
    return [_vue(db, i, interne=True) for i in service.lister(db, demande_id)]


# Client


@router.get(
    "/demandes/{demande_id}/intervention",
    response_model=InterventionInterne | InterventionClient,
    tags=PERSONNEL,
)
def courante(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    intervention = service.courante(db, demande_id, utilisateur)
    return _vue(db, intervention, interne=est_interne(utilisateur))


@router.get(
    "/demandes/{demande_id}/intervention/photo-reparateur",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}}}},
    tags=PERSONNEL,
)
def photo_du_reparateur(
    demande_id: uuid.UUID,
    utilisateur: ClientOuInterne,
    db: DbSession,
    stockage: ServiceStockage,
):
    """Le visage de la personne attendue, avant sa venue."""
    intervention = service.courante(db, demande_id, utilisateur)
    contenu = reparateurs.lire_document(
        db, stockage, intervention.reparateur_id, reparateurs.Document.PHOTO
    )
    return Response(
        contenu,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-cache"},
    )


@router.post("/demandes/{demande_id}/valider", response_model=InterventionClient, tags=PERSONNEL)
def valider(demande_id: uuid.UUID, client: Client, db: DbSession):
    """Le client confirme que le travail est fait."""
    return _vue(db, service.valider(db, demande_id, client), interne=False)


# Réparateur


@router.get("/moi/interventions", response_model=list[InterventionReparateur], tags=MOI)
def mes_interventions(reparateur: ReparateurConnecte, db: DbSession, page: Pagination):
    interventions = service.mes_interventions(db, reparateur, page.limite, page.decalage)
    return [vue_mission(db, i) for i in interventions]


@router.get("/moi/interventions/{intervention_id}", response_model=InterventionReparateur, tags=MOI)
def mon_intervention(intervention_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return vue_mission(db, service.mon_intervention(db, reparateur, intervention_id))


@router.post(
    "/moi/interventions/{intervention_id}/photos",
    response_model=PieceLue,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Photo déjà reçue avec cette clé"}},
    tags=MOI,
)
def ajouter_photo(
    intervention_id: uuid.UUID,
    reparateur: ReparateurConnecte,
    db: DbSession,
    stockage: ServiceStockage,
    response: Response,
    cle_envoi: Annotated[uuid.UUID, Form()],
    phase: Annotated[Literal["avant", "apres", "justificatif"], Form()],
    fichier: Annotated[UploadFile, File(description="Photo du chantier ou d'un reçu")],
):
    piece, creee = service.ajouter_preuve(
        db, stockage, reparateur, intervention_id, Phase(phase), cle_envoi, fichier
    )
    if not creee:
        response.status_code = status.HTTP_200_OK
    return piece


@router.post(
    "/moi/interventions/{intervention_id}/demarrer",
    response_model=InterventionReparateur,
    tags=MOI,
)
def demarrer(intervention_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    """Début des travaux, après les photos « avant »."""
    return vue_mission(db, service.demarrer(db, reparateur, intervention_id))


@router.post(
    "/moi/interventions/{intervention_id}/terminer",
    response_model=InterventionReparateur,
    tags=MOI,
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def terminer(intervention_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    """Envoie les preuves au client, après les photos « après »."""
    return vue_mission(db, service.terminer(db, reparateur, intervention_id))


@router.post(
    "/moi/interventions/{intervention_id}/complement",
    response_model=InterventionReparateur,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Complément déjà reçu"}},
    tags=MOI,
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def demander_complement(
    intervention_id: uuid.UUID,
    donnees: ComplementSaisie,
    reparateur: ReparateurConnecte,
    db: DbSession,
    response: Response,
):
    """Signale un travail en plus. Ne pas le faire avant que la réponse soit « accepte »."""
    _, cree = service.demander_complement(db, reparateur, intervention_id, donnees)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return vue_mission(db, service.mon_intervention(db, reparateur, intervention_id))
