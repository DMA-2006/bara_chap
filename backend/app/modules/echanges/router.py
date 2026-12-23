import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Query, Response, UploadFile, status

from app.core.database import DbSession
from app.core.fichiers import reponse_fichier
from app.core.stockage import ServiceStockage
from app.modules.auth.dependencies import (
    ClientOuInterne,
    ReparateurConnecte,
    UtilisateurCourant,
)
from app.modules.comptes.models import Utilisateur
from app.modules.echanges import service
from app.modules.echanges.models import Canal, Message
from app.modules.echanges.schemas import Fil, MessageCreation, MessageLu, PieceLue, PieceResume

router = APIRouter()

DEJA_RECU = {200: {"description": "Envoi déjà reçu avec cette clé"}}


def _vue(message: Message, lecteur: Utilisateur) -> MessageLu:
    piece = message.piece_jointe
    return MessageLu(
        numero=message.numero,
        id=message.id,
        canal=message.canal,
        reparateur_id=message.reparateur_id,
        emetteur=message.emetteur,
        de_moi=message.auteur_id == lecteur.id,
        type=message.type,
        contenu=message.contenu,
        piece_jointe=PieceResume.model_validate(piece) if piece else None,
        cree_le=message.cree_le,
    )


@router.get("/demandes/{demande_id}/messages", response_model=list[MessageLu], tags=["messages"])
def lire_messages(
    demande_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    canal: Canal | None = None,
    reparateur_id: uuid.UUID | None = None,
    apres: Annotated[int, Query(ge=0, description="Dernier numéro déjà reçu")] = 0,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
):
    fil = service.resoudre_fil(db, demande_id, utilisateur, canal, reparateur_id)
    return [_vue(m, utilisateur) for m in service.lire_fil(db, fil, apres, limite)]


@router.post(
    "/demandes/{demande_id}/messages",
    response_model=MessageLu,
    status_code=status.HTTP_201_CREATED,
    responses=DEJA_RECU,
    tags=["messages"],
)
def envoyer_message(
    demande_id: uuid.UUID,
    donnees: MessageCreation,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    response: Response,
):
    fil = service.resoudre_fil(db, demande_id, utilisateur, donnees.canal, donnees.reparateur_id)
    message, cree = service.envoyer_texte(db, fil, utilisateur, donnees.cle_envoi, donnees.contenu)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return _vue(message, utilisateur)


@router.post(
    "/demandes/{demande_id}/messages/fichier",
    response_model=MessageLu,
    status_code=status.HTTP_201_CREATED,
    responses=DEJA_RECU,
    tags=["messages"],
)
def envoyer_fichier(
    demande_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    stockage: ServiceStockage,
    response: Response,
    cle_envoi: Annotated[uuid.UUID, Form()],
    fichier: Annotated[UploadFile, File(description="Photo, note vocale ou document PDF")],
    canal: Annotated[Canal | None, Form()] = None,
    reparateur_id: Annotated[uuid.UUID | None, Form()] = None,
):
    fil = service.resoudre_fil(db, demande_id, utilisateur, canal, reparateur_id)
    message, cree = service.envoyer_fichier(db, stockage, fil, utilisateur, cle_envoi, fichier)
    if not cree:
        response.status_code = status.HTTP_200_OK
    return _vue(message, utilisateur)


@router.post(
    "/demandes/{demande_id}/pieces-jointes",
    response_model=PieceLue,
    status_code=status.HTTP_201_CREATED,
    responses=DEJA_RECU,
    tags=["fichiers"],
)
def ajouter_fichier(
    demande_id: uuid.UUID,
    utilisateur: ClientOuInterne,
    db: DbSession,
    stockage: ServiceStockage,
    response: Response,
    cle_envoi: Annotated[uuid.UUID, Form()],
    fichier: Annotated[UploadFile, File(description="Photo ou note vocale de la panne")],
):
    piece, creee = service.ajouter_a_la_demande(
        db, stockage, demande_id, utilisateur, cle_envoi, fichier
    )
    if not creee:
        response.status_code = status.HTTP_200_OK
    return piece


@router.get(
    "/demandes/{demande_id}/pieces-jointes", response_model=list[PieceLue], tags=["fichiers"]
)
def lister_fichiers(demande_id: uuid.UUID, utilisateur: ClientOuInterne, db: DbSession):
    return service.lister_pieces(db, demande_id, utilisateur)


@router.get(
    "/pieces-jointes/{piece_id}/contenu",
    response_class=Response,
    responses={200: {"content": {"image/jpeg": {}, "audio/*": {}, "application/pdf": {}}}},
    tags=["fichiers"],
)
def telecharger(
    piece_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    stockage: ServiceStockage,
):
    piece = service.piece_accessible(db, piece_id, utilisateur)
    return reponse_fichier(
        stockage.lire(piece.cle_stockage), piece.type_mime, "private, max-age=86400", piece.nom
    )


@router.get("/moi/fils", response_model=list[Fil], tags=["mon compte"])
def mes_fils(reparateur: ReparateurConnecte, db: DbSession):
    """Les demandes sur lesquelles BARA'CHAP a écrit à ce réparateur."""
    return [
        Fil(
            demande_id=demande.id,
            reference=demande.reference,
            categorie=demande.categorie,
            commune=demande.commune,
            statut=demande.statut,
            dernier_numero=numero,
        )
        for demande, numero in service.fils_du_reparateur(db, reparateur)
    ]
