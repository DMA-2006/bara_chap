"""Consultation des réparateurs et prix qu'ils proposent (RG1)."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur
from app.modules.demandes.etats import verrouiller_demande
from app.modules.demandes.models import Demande, Statut
from app.modules.diagnostics import effets as diagnostics
from app.modules.echanges.models import Canal, Phase, PieceJointe
from app.modules.notifications import service as notifications
from app.modules.notifications.models import Evenement
from app.modules.offres.models import STATUTS_ACTIFS, Offre, StatutOffre, TypeOffre
from app.modules.offres.schemas import Consultation, PrixPropose
from app.modules.parametres import service as parametres
from app.modules.reparateurs.models import Reparateur

EN_ATTENTE_DE_REPONSE = (StatutOffre.SOLLICITEE, StatutOffre.PROPOSEE)
# ACCEPTEE : le temps de trouver un remplaçant au réparateur retenu.
STATUTS_DE_CONSULTATION = (Statut.EN_QUALIFICATION, Statut.ACCEPTEE)


def _introuvable() -> ErreurMetier:
    return ErreurMetier(404, "offre_introuvable", "Offre introuvable")


def _consultation_close() -> ErreurMetier:
    return ErreurMetier(409, "consultation_close", "La consultation n'est pas ouverte")


def peut_repondre(offre: Offre) -> bool:
    """Envoyer ou corriger son prix en réponse à une consultation."""
    return (
        offre.type == TypeOffre.INITIAL
        and offre.statut in EN_ATTENTE_DE_REPONSE
        and offre.demande.statut in STATUTS_DE_CONSULTATION
    )


def _peut_renoncer(offre: Offre) -> bool:
    if offre.type == TypeOffre.COMPLEMENTAIRE:
        return offre.statut == StatutOffre.PROPOSEE and offre.demande.statut == Statut.EN_COURS
    return peut_repondre(offre)


def trouver(db: Session, demande_id: uuid.UUID, offre_id: uuid.UUID) -> Offre:
    offre = db.scalar(
        select(Offre)
        .where(Offre.id == offre_id, Offre.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if offre is None:
        raise _introuvable()
    return offre


def initiale_retenue(db: Session, demande_id: uuid.UUID) -> Offre | None:
    """L'offre du réparateur choisi pour la demande."""
    return db.scalar(
        select(Offre)
        .where(
            Offre.demande_id == demande_id,
            Offre.type == TypeOffre.INITIAL,
            Offre.statut == StatutOffre.RETENUE,
        )
        .execution_options(populate_existing=True)
    )


def _consultation_ouverte(db: Session, demande: Demande) -> bool:
    if demande.statut == Statut.EN_QUALIFICATION:
        return True
    # Remplacement : le devis est accepté mais plus aucun réparateur n'est retenu.
    return demande.statut == Statut.ACCEPTEE and initiale_retenue(db, demande.id) is None


def _pieces_partageables(
    db: Session, demande_id: uuid.UUID, piece_ids: list[uuid.UUID]
) -> list[PieceJointe]:
    """Seuls les fichiers de la panne et ceux du fil client se partagent."""
    pieces = []
    for piece_id in dict.fromkeys(piece_ids):
        piece = db.get(PieceJointe, piece_id)
        partageable = (
            piece is not None
            and piece.demande_id == demande_id
            and (
                piece.phase == Phase.DEMANDE
                or (piece.message is not None and piece.message.canal == Canal.CLIENT)
            )
        )
        if not partageable:
            raise ErreurMetier(
                422, "fichier_non_partageable", "Ce fichier ne peut pas être partagé"
            )
        pieces.append(piece)
    return pieces


def _verifier_nombre(db: Session, demande_id: uuid.UUID) -> None:
    actives = db.scalar(
        select(func.count())
        .select_from(Offre)
        .where(
            Offre.demande_id == demande_id,
            Offre.type == TypeOffre.INITIAL,
            Offre.statut.in_(STATUTS_ACTIFS),
        )
    )
    maximum = parametres.lire(db, parametres.Cle.CONSULTATION_MAX_REPARATEURS)
    if actives >= maximum:
        raise ErreurMetier(409, "trop_de_reparateurs", f"{maximum} réparateurs au plus par demande")


def consulter(
    db: Session, demande_id: uuid.UUID, donnees: Consultation, auteur: Utilisateur
) -> tuple[Offre, bool]:
    """Consulte un réparateur, ou met à jour ce qui lui est montré. Renvoie (offre, créée)."""
    demande = verrouiller_demande(db, demande_id)
    if not _consultation_ouverte(db, demande):
        raise _consultation_close()
    reparateur = db.get(Reparateur, donnees.reparateur_id)
    if reparateur is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    if not reparateur.en_regle:
        raise ErreurMetier(409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif")
    pieces = _pieces_partageables(db, demande_id, donnees.piece_ids)

    offre = db.scalar(
        select(Offre)
        .where(
            Offre.demande_id == demande_id,
            Offre.reparateur_id == donnees.reparateur_id,
            Offre.type == TypeOffre.INITIAL,
        )
        .execution_options(populate_existing=True)
    )
    creee = offre is None
    # Le réparateur est prévenu d'une consultation, pas d'une mise à jour de ce qu'il voit.
    sollicitee = creee or offre.statut not in STATUTS_ACTIFS
    if sollicitee:
        _verifier_nombre(db, demande_id)
    if creee:
        offre = Offre(demande=demande, reparateur=reparateur, sollicitee_par=auteur.id)
        db.add(offre)
    elif offre.statut not in STATUTS_ACTIFS:
        # Nouvelle consultation d'un réparateur écarté ou qui avait renoncé.
        offre.statut = StatutOffre.SOLLICITEE
        offre.prix_main_oeuvre = offre.prix_materiaux = offre.delai_heures = None
        offre.sollicitee_par = auteur.id
        offre.sollicitee_le = maintenant()
        offre.repondu_le = None
    offre.description = donnees.description
    offre.pieces = pieces
    if sollicitee:
        db.flush()
        notifications.prevoir(db, demande_id, Evenement.CONSULTATION, offre_id=offre.id)
    db.commit()
    return offre, creee


def lister(db: Session, demande_id: uuid.UUID) -> list[Offre]:
    if db.get(Demande, demande_id) is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    return list(
        db.scalars(
            select(Offre)
            .where(Offre.demande_id == demande_id)
            .order_by(Offre.sollicitee_le, Offre.id)
        )
    )


def refuser(db: Session, demande_id: uuid.UUID, offre_id: uuid.UUID) -> Offre:
    demande = verrouiller_demande(db, demande_id)
    offre = trouver(db, demande_id, offre_id)
    # Après l'accord et avant l'affectation, on peut changer de réparateur.
    remplacable = offre.type == TypeOffre.INITIAL and demande.statut == Statut.ACCEPTEE
    if offre.statut == StatutOffre.RETENUE and not remplacable:
        raise ErreurMetier(409, "offre_retenue", "Un devis repose sur cette offre")
    offre.statut = StatutOffre.REFUSEE
    diagnostics.liberer(db, demande_id, offre.reparateur_id)
    db.commit()
    return offre


def mes_offres(db: Session, reparateur: Utilisateur, limite: int, decalage: int) -> list[Offre]:
    """Les consultations. Les compléments se suivent dans l'intervention."""
    fiche = db.get(Reparateur, reparateur.id)
    if fiche is None or not fiche.en_regle:
        return []
    return list(
        db.scalars(
            select(Offre)
            .where(Offre.reparateur_id == reparateur.id, Offre.type == TypeOffre.INITIAL)
            .order_by(Offre.sollicitee_le.desc(), Offre.id)
            .limit(limite)
            .offset(decalage)
        )
    )


def mon_offre(db: Session, reparateur: Utilisateur, offre_id: uuid.UUID) -> Offre:
    """L'offre d'un autre réparateur est « introuvable »."""
    offre = db.get(Offre, offre_id)
    if offre is None or offre.reparateur_id != reparateur.id or not offre.reparateur.en_regle:
        raise _introuvable()
    return offre


def _verrouiller_mon_offre(db: Session, reparateur: Utilisateur, offre_id: uuid.UUID) -> Offre:
    offre = mon_offre(db, reparateur, offre_id)
    verrouiller_demande(db, offre.demande_id)
    db.refresh(offre)  # relue après le verrou
    return offre


def proposer_prix(
    db: Session, reparateur: Utilisateur, offre_id: uuid.UUID, prix: PrixPropose
) -> Offre:
    offre = _verrouiller_mon_offre(db, reparateur, offre_id)
    saisie = prix.model_dump()
    deja_recu = offre.statut in (StatutOffre.PROPOSEE, StatutOffre.RETENUE) and all(
        getattr(offre, champ) == valeur for champ, valeur in saisie.items()
    )
    if deja_recu:  # renvoi après une coupure
        return offre
    if not peut_repondre(offre):
        raise _consultation_close()
    for champ, valeur in saisie.items():
        setattr(offre, champ, valeur)
    offre.statut = StatutOffre.PROPOSEE
    offre.repondu_le = maintenant()
    db.commit()
    return offre


def decliner(db: Session, reparateur: Utilisateur, offre_id: uuid.UUID) -> Offre:
    offre = _verrouiller_mon_offre(db, reparateur, offre_id)
    if offre.statut == StatutOffre.DECLINEE:
        return offre
    if not _peut_renoncer(offre):
        raise _consultation_close()
    offre.statut = StatutOffre.DECLINEE
    offre.repondu_le = maintenant()
    diagnostics.liberer(db, offre.demande_id, offre.reparateur_id)
    db.commit()
    return offre
