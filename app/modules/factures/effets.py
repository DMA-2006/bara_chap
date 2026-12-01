"""Ce que les factures imposent au reste du dossier."""

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.modules.demandes import etats
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, Statut
from app.modules.factures.models import Facture
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres

MOTIF_PAYEE = "Facture payée"


def facture_de(db: Session, demande_id: uuid.UUID) -> Facture | None:
    return db.scalar(
        select(Facture)
        .where(Facture.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )


def suivre_le_paiement(
    db: Session, demande: Demande, auteur_id: uuid.UUID, motif_correction: str | None = None
) -> None:
    """Accorde la facture et le statut avec les paiements (T12, et T24 après correction).

    La demande doit être verrouillée. Ne fait pas commit().
    """
    facture = facture_de(db, demande.id)
    if facture is None:
        return
    if soldes.solde_client(db, demande).reste == 0:
        facture.payee_le = facture.payee_le or maintenant()
        if demande.statut == Statut.FACTUREE:
            etats.changer_statut(
                db, demande.id, Statut.CLOTUREE, Acteur.SYSTEME, auteur_id, MOTIF_PAYEE
            )
        return
    facture.payee_le = None
    if demande.statut == Statut.CLOTUREE:
        etats.changer_statut(
            db, demande.id, Statut.FACTUREE, Acteur.ADMIN, auteur_id, motif_correction
        )


def impaye_bloquant(db: Session, entreprise_id: uuid.UUID) -> bool:
    """RG11 : une facture impayée, émise depuis le délai de blocage ou plus."""
    jours = parametres.lire(db, parametres.Cle.BLOCAGE_IMPAYE_JOURS)
    requete = (
        select(Facture.id)
        .join(Demande, Demande.id == Facture.demande_id)
        .where(
            Demande.entreprise_id == entreprise_id,
            Facture.payee_le.is_(None),
            Facture.emise_le <= maintenant() - timedelta(days=jours),
        )
    )
    return db.scalar(requete.limit(1)) is not None
