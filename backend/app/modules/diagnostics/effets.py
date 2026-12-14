"""Effets d'un changement de dossier sur le diagnostic.

Ces fonctions supposent la demande déjà verrouillée et ne font pas commit().
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.diagnostics.models import ACTIFS, Diagnostic, StatutDiagnostic


def actif(db: Session, demande_id: uuid.UUID) -> Diagnostic | None:
    return db.scalar(
        select(Diagnostic)
        .where(Diagnostic.demande_id == demande_id, Diagnostic.statut.in_(ACTIFS))
        .execution_options(populate_existing=True)
    )


def annuler(diagnostic: Diagnostic, motif: str) -> None:
    """Avant la visite seulement : elle n'est plus due, ni au client ni au réparateur."""
    diagnostic.statut = StatutDiagnostic.ANNULE
    diagnostic.annulation_motif = motif


def liberer(db: Session, demande_id: uuid.UUID, reparateur_id: uuid.UUID) -> None:
    """Le réparateur quitte la consultation : sa visite est à programmer de nouveau."""
    diagnostic = actif(db, demande_id)
    if (
        diagnostic
        and diagnostic.statut == StatutDiagnostic.PLANIFIE
        and diagnostic.reparateur_id == reparateur_id
    ):
        diagnostic.statut = StatutDiagnostic.ACCEPTE
        diagnostic.reparateur = None
        diagnostic.creneau_debut = diagnostic.creneau_fin = diagnostic.planifie_par = None
