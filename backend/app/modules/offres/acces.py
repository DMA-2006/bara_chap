"""Ce qu'une consultation ouvre à un réparateur (RG7)."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.demandes.models import Demande, Statut
from app.modules.offres.models import STATUTS_ACTIFS, Offre, offre_piece

DEMANDES_FERMEES = (Statut.ANNULEE, Statut.CLOTUREE)


def dossier_visible(offre: Offre) -> bool:
    """La description et les fichiers partagés ne se lisent que tant qu'il est concerné."""
    return offre.statut in STATUTS_ACTIFS and offre.demande.statut not in DEMANDES_FERMEES


def _consultations_actives(reparateur_id: uuid.UUID):
    return (
        select(Offre.id)
        .join(Demande, Demande.id == Offre.demande_id)
        .where(
            Offre.reparateur_id == reparateur_id,
            Offre.statut.in_(STATUTS_ACTIFS),
            Demande.statut.not_in(DEMANDES_FERMEES),
        )
    )


def consultation_active(db: Session, demande_id: uuid.UUID, reparateur_id: uuid.UUID) -> bool:
    requete = _consultations_actives(reparateur_id).where(Offre.demande_id == demande_id)
    return db.scalar(requete.limit(1)) is not None


def piece_partagee(db: Session, piece_id: uuid.UUID, reparateur_id: uuid.UUID) -> bool:
    requete = (
        _consultations_actives(reparateur_id)
        .join(offre_piece, offre_piece.c.offre_id == Offre.id)
        .where(offre_piece.c.piece_id == piece_id)
    )
    return db.scalar(requete.limit(1)) is not None
