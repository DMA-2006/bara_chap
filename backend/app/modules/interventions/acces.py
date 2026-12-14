"""Qui peut voir les photos prises sur place (RG7)."""

import uuid

from sqlalchemy.orm import Session

from app.modules.demandes.models import Statut
from app.modules.echanges.models import Phase, PieceJointe
from app.modules.interventions.models import Intervention

# Le client juge le travail une fois les preuves envoyées.
PREUVES_VISIBLES_AU_CLIENT = (
    Statut.PREUVES_ENVOYEES,
    Statut.VALIDEE,
    Statut.FACTUREE,
    Statut.CLOTUREE,
    Statut.EN_LITIGE,
)


def preuves_visibles_par_le_client(intervention: Intervention) -> bool:
    return (
        intervention.annulee_le is None
        and intervention.demande.statut in PREUVES_VISIBLES_AU_CLIENT
    )


def _intervention_de(db: Session, piece: PieceJointe) -> Intervention | None:
    if piece.intervention_id is None:
        return None
    return db.get(Intervention, piece.intervention_id)


def preuve_visible_par_le_client(db: Session, piece: PieceJointe) -> bool:
    """L'appartenance de la demande au client est vérifiée par l'appelant."""
    # Les reçus des matériaux montrent le coût du réparateur : jamais pour le client.
    if piece.phase not in (Phase.AVANT, Phase.APRES):
        return False
    intervention = _intervention_de(db, piece)
    return intervention is not None and preuves_visibles_par_le_client(intervention)


def preuve_du_reparateur(db: Session, piece: PieceJointe, reparateur_id: uuid.UUID) -> bool:
    intervention = _intervention_de(db, piece)
    return (
        intervention is not None
        and intervention.reparateur_id == reparateur_id
        and intervention.annulee_le is None
    )
