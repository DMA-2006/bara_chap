"""Effets d'un changement de dossier sur la mission en cours.

Ces fonctions supposent la demande déjà verrouillée et ne font pas commit().
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.modules.devis import effets as devis
from app.modules.interventions.models import Intervention


def active(db: Session, demande_id: uuid.UUID) -> Intervention | None:
    return db.scalar(
        select(Intervention)
        .where(Intervention.demande_id == demande_id, Intervention.annulee_le.is_(None))
        .execution_options(populate_existing=True)
    )


def retirer(db: Session, intervention: Intervention, motif: str, indemnite: int = 0) -> None:
    """Le réparateur perd la mission, l'adresse et ses offres sur le dossier."""
    intervention.annulee_le = maintenant()
    intervention.annulation_motif = motif
    intervention.indemnite = indemnite
    devis.ecarter_les_offres(db, intervention.demande_id, reparateur_id=intervention.reparateur_id)
