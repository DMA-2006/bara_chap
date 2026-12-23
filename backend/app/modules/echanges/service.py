"""Messages et fichiers, avec le cloisonnement entre client et réparateurs (RG7)."""

import uuid
from dataclasses import dataclass

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import FichierPret, nom_de_document, preparer_envoi
from app.core.stockage import Stockage, nouvelle_cle
from app.modules.comptes.models import MembreEntreprise, Role, Utilisateur
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import verrouiller_demande
from app.modules.demandes.models import Demande, Statut
from app.modules.echanges.models import (
    Canal,
    Message,
    Phase,
    PieceJointe,
    TypeMessage,
    TypePiece,
)
from app.modules.interventions import acces as interventions
from app.modules.offres import acces as consultations
from app.modules.reparateurs.models import Reparateur

INTERNES = (Role.OPERATEUR, Role.ADMIN)
# Statuts où l'on complète encore la description de la panne.
STATUTS_OUVERTS_AUX_FICHIERS = (Statut.NOUVELLE, Statut.EN_QUALIFICATION)


@dataclass(frozen=True)
class FilCible:
    demande: Demande
    canal: Canal
    reparateur_id: uuid.UUID | None


def _introuvable() -> ErreurMetier:
    return ErreurMetier(404, "demande_introuvable", "Demande introuvable")


def _cle_reutilisee() -> ErreurMetier:
    return ErreurMetier(409, "cle_envoi_reutilisee", "Cette clé d'envoi a déjà servi ailleurs")


def _reparateur_en_regle(reparateur: Reparateur | None) -> bool:
    return reparateur is not None and reparateur.en_regle


def _a_un_fil(db: Session, demande_id: uuid.UUID, reparateur_id: uuid.UUID) -> bool:
    requete = select(Message.id).where(
        Message.demande_id == demande_id, Message.reparateur_id == reparateur_id
    )
    return db.scalar(requete.limit(1)) is not None


def _agit_en_prestataire(
    db: Session,
    demande_id: uuid.UUID,
    utilisateur: Utilisateur,
    canal: Canal | None,
    reparateur_id: uuid.UUID | None,
) -> bool:
    """Un compte public lit le fil réparateur s'il est prestataire, sauf sur ses propres
    demandes de client (où il ne vise pas expressément son fil réparateur)."""
    if utilisateur.role in INTERNES or db.get(Reparateur, utilisateur.id) is None:
        return False
    if canal == Canal.REPARATEUR or reparateur_id is not None:
        return True
    demande = db.get(Demande, demande_id)
    if demande is None:
        return True
    return db.get(MembreEntreprise, (utilisateur.id, demande.entreprise_id)) is None


def resoudre_fil(
    db: Session,
    demande_id: uuid.UUID,
    utilisateur: Utilisateur,
    canal: Canal | None,
    reparateur_id: uuid.UUID | None,
) -> FilCible:
    """Détermine le seul fil auquel la personne a droit pour cette demande."""
    if _agit_en_prestataire(db, demande_id, utilisateur, canal, reparateur_id):
        if canal == Canal.CLIENT or reparateur_id not in (None, utilisateur.id):
            raise ErreurMetier(403, "acces_refuse", "Accès refusé")
        # Seul BARA'CHAP ouvre un fil, en écrivant ou en consultant le réparateur.
        # Sinon la demande n'existe pas pour lui.
        if not _reparateur_en_regle(db.get(Reparateur, utilisateur.id)) or not (
            _a_un_fil(db, demande_id, utilisateur.id)
            or consultations.consultation_active(db, demande_id, utilisateur.id)
        ):
            raise _introuvable()
        return FilCible(db.get_one(Demande, demande_id), Canal.REPARATEUR, utilisateur.id)

    demande = demandes.demande_accessible(db, demande_id, utilisateur)
    if utilisateur.role not in INTERNES:
        if canal == Canal.REPARATEUR or reparateur_id is not None:
            raise ErreurMetier(403, "acces_refuse", "Accès refusé")
        return FilCible(demande, Canal.CLIENT, None)

    canal = canal or Canal.CLIENT
    if (canal == Canal.REPARATEUR) != (reparateur_id is not None):
        raise ErreurMetier(
            422,
            "fil_incoherent",
            "reparateur_id est obligatoire pour le canal réparateur, et interdit sinon",
        )
    if reparateur_id is not None and db.get(Reparateur, reparateur_id) is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    return FilCible(demande, canal, reparateur_id)


def _verifier_destinataire(db: Session, fil: FilCible, auteur: Utilisateur) -> None:
    if auteur.role in INTERNES and fil.reparateur_id is not None:
        if not _reparateur_en_regle(db.get(Reparateur, fil.reparateur_id)):
            raise ErreurMetier(
                409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif"
            )


def lire_fil(db: Session, fil: FilCible, apres: int, limite: int) -> list[Message]:
    condition_reparateur = (
        Message.reparateur_id.is_(None)
        if fil.reparateur_id is None
        else Message.reparateur_id == fil.reparateur_id
    )
    return list(
        db.scalars(
            select(Message)
            .where(
                Message.demande_id == fil.demande.id,
                Message.canal == fil.canal,
                condition_reparateur,
                Message.numero > apres,
            )
            .order_by(Message.numero)
            .limit(limite)
        )
    )


def _message_deja_recu(
    db: Session, fil: FilCible, auteur: Utilisateur, cle_envoi: uuid.UUID
) -> Message | None:
    message = db.scalar(
        select(Message).where(Message.auteur_id == auteur.id, Message.cle_envoi == cle_envoi)
    )
    if message and (message.demande_id, message.canal, message.reparateur_id) != (
        fil.demande.id,
        fil.canal,
        fil.reparateur_id,
    ):
        raise _cle_reutilisee()
    return message


def _nouveau_message(fil: FilCible, auteur: Utilisateur, cle_envoi: uuid.UUID, **champs) -> Message:
    return Message(
        demande_id=fil.demande.id,
        auteur=auteur,
        canal=fil.canal,
        reparateur_id=fil.reparateur_id,
        cle_envoi=cle_envoi,
        **champs,
    )


def envoyer_texte(
    db: Session, fil: FilCible, auteur: Utilisateur, cle_envoi: uuid.UUID, contenu: str
) -> tuple[Message, bool]:
    # Un message à la fois par demande : les numéros apparaissent dans l'ordre.
    verrouiller_demande(db, fil.demande.id)
    existant = _message_deja_recu(db, fil, auteur, cle_envoi)
    if existant:
        return existant, False
    _verifier_destinataire(db, fil, auteur)
    message = _nouveau_message(
        fil, auteur, cle_envoi, type=TypeMessage.TEXTE, contenu=contenu, piece_jointe=None
    )
    db.add(message)
    _valider(db)
    return message, True


def _valider(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError as erreur:
        db.rollback()
        raise _cle_reutilisee() from erreur


def enregistrer_avec_fichier(
    db: Session, stockage: Stockage, piece: PieceJointe, pret: FichierPret
) -> None:
    stockage.ecrire(piece.cle_stockage, pret.contenu)
    try:
        db.add(piece)
        _valider(db)
    except Exception:
        stockage.supprimer(piece.cle_stockage)
        raise


def nouvelle_piece(
    demande_id: uuid.UUID, auteur_id: uuid.UUID, cle_envoi: uuid.UUID, pret: FichierPret, **champs
) -> PieceJointe:
    return PieceJointe(
        demande_id=demande_id,
        auteur_id=auteur_id,
        cle_envoi=cle_envoi,
        type=TypePiece(pret.type),
        type_mime=pret.type_mime,
        taille=len(pret.contenu),
        cle_stockage=nouvelle_cle(f"demandes/{demande_id}", pret.extension),
        **champs,
    )


def envoyer_fichier(
    db: Session,
    stockage: Stockage,
    fil: FilCible,
    auteur: Utilisateur,
    cle_envoi: uuid.UUID,
    envoi: UploadFile,
) -> tuple[Message, bool]:
    existant = _message_deja_recu(db, fil, auteur, cle_envoi)
    if existant:
        return existant, False
    _verifier_destinataire(db, fil, auteur)
    # Hors verrou : le traitement d'image est lent.
    pret = preparer_envoi(envoi, messagerie=True)

    verrouiller_demande(db, fil.demande.id)
    existant = _message_deja_recu(db, fil, auteur, cle_envoi)
    if existant:
        return existant, False
    message = _nouveau_message(fil, auteur, cle_envoi, type=TypeMessage(pret.type))
    nom = nom_de_document(envoi.filename) if pret.type == "document" else None
    piece = nouvelle_piece(
        fil.demande.id, auteur.id, cle_envoi, pret, phase=Phase.MESSAGE, message=message, nom=nom
    )
    enregistrer_avec_fichier(db, stockage, piece, pret)
    return message, True


def _piece_deja_recue(
    db: Session, demande_id: uuid.UUID, auteur: Utilisateur, cle_envoi: uuid.UUID
) -> PieceJointe | None:
    piece = db.scalar(
        select(PieceJointe).where(
            PieceJointe.auteur_id == auteur.id, PieceJointe.cle_envoi == cle_envoi
        )
    )
    if piece and (piece.demande_id != demande_id or piece.phase != Phase.DEMANDE):
        raise _cle_reutilisee()
    return piece


def _verifier_ajout(db: Session, demande: Demande) -> None:
    if demande.statut not in STATUTS_OUVERTS_AUX_FICHIERS:
        raise ErreurMetier(409, "ajout_impossible", "Cette demande n'accepte plus de fichiers")
    nombre = db.scalar(
        select(func.count())
        .select_from(PieceJointe)
        .where(PieceJointe.demande_id == demande.id, PieceJointe.phase == Phase.DEMANDE)
    )
    if nombre >= get_settings().max_fichiers_par_demande:
        raise ErreurMetier(409, "trop_de_fichiers", "Nombre maximal de fichiers atteint")


def ajouter_a_la_demande(
    db: Session,
    stockage: Stockage,
    demande_id: uuid.UUID,
    auteur: Utilisateur,
    cle_envoi: uuid.UUID,
    envoi: UploadFile,
) -> tuple[PieceJointe, bool]:
    demande = demandes.demande_accessible(db, demande_id, auteur)
    existante = _piece_deja_recue(db, demande_id, auteur, cle_envoi)
    if existante:
        return existante, False
    _verifier_ajout(db, demande)
    pret = preparer_envoi(envoi)

    # Un même envoi répété en parallèle, ou la limite atteinte entre-temps.
    demande = verrouiller_demande(db, demande_id)
    existante = _piece_deja_recue(db, demande_id, auteur, cle_envoi)
    if existante:
        return existante, False
    _verifier_ajout(db, demande)
    piece = nouvelle_piece(demande_id, auteur.id, cle_envoi, pret, phase=Phase.DEMANDE)
    enregistrer_avec_fichier(db, stockage, piece, pret)
    return piece, True


def lister_pieces(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> list:
    demandes.demande_accessible(db, demande_id, utilisateur)
    requete = (
        select(PieceJointe)
        .where(PieceJointe.demande_id == demande_id)
        .order_by(PieceJointe.cree_le, PieceJointe.id)
    )
    if utilisateur.role not in INTERNES:
        # Les fichiers des fils se lisent dans les messages ; ceux des réparateurs, jamais.
        requete = requete.where(PieceJointe.phase == Phase.DEMANDE)
    return list(db.scalars(requete))


def piece_accessible(db: Session, piece_id: uuid.UUID, utilisateur: Utilisateur) -> PieceJointe:
    """Liste blanche : tout ce qui n'est pas explicitement permis est « introuvable »."""
    introuvable = ErreurMetier(404, "fichier_introuvable", "Fichier introuvable")
    piece = db.get(PieceJointe, piece_id)
    if piece is None:
        raise introuvable
    if utilisateur.role in INTERNES:
        return piece

    message = piece.message
    # Un compte peut être client et prestataire : client des demandes de son entreprise,
    # prestataire ailleurs.
    demande = db.get_one(Demande, piece.demande_id)
    client_de_la_demande = (
        db.get(MembreEntreprise, (utilisateur.id, demande.entreprise_id)) is not None
    )
    if client_de_la_demande:
        if (
            piece.phase == Phase.DEMANDE
            or (message and message.canal == Canal.CLIENT)
            or interventions.preuve_visible_par_le_client(db, piece)
        ):
            return piece
    if _reparateur_en_regle(db.get(Reparateur, utilisateur.id)):
        # Les fichiers de son fil, ceux partagés avec lui, et les photos de sa mission.
        if (
            (message is not None and message.reparateur_id == utilisateur.id)
            or consultations.piece_partagee(db, piece.id, utilisateur.id)
            or interventions.preuve_du_reparateur(db, piece, utilisateur.id)
        ):
            return piece
    raise introuvable


def fils_du_reparateur(db: Session, reparateur: Utilisateur) -> list[tuple[Demande, int]]:
    if not _reparateur_en_regle(db.get(Reparateur, reparateur.id)):
        return []
    dernier = func.max(Message.numero).label("dernier")
    sous_requete = (
        select(Message.demande_id, dernier)
        .where(Message.reparateur_id == reparateur.id)
        .group_by(Message.demande_id)
        .subquery()
    )
    lignes = db.execute(
        select(Demande, sous_requete.c.dernier)
        .join(sous_requete, sous_requete.c.demande_id == Demande.id)
        .order_by(sous_requete.c.dernier.desc())
    )
    return [(demande, numero) for demande, numero in lignes]
