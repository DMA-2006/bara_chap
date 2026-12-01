"""Effets d'un changement de dossier sur les devis et les offres.

Ces fonctions supposent la demande déjà verrouillée et ne font pas commit().
"""

import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.offres.models import STATUTS_ACTIFS, Offre, StatutOffre, TypeOffre


def accords(db: Session, demande_ids: list[uuid.UUID]) -> dict[uuid.UUID, datetime]:
    """Date de l'accord du client sur le devis initial, par demande."""
    lignes = db.execute(
        select(Devis.demande_id, Devis.repondu_le).where(
            Devis.demande_id.in_(demande_ids),
            Devis.type == TypeDevis.INITIAL,
            Devis.statut == StatutDevis.ACCEPTE,
        )
    )
    return dict(lignes.all())


def ecarter_les_offres(
    db: Session,
    demande_id: uuid.UUID,
    sauf: uuid.UUID | None = None,
    reparateur_id: uuid.UUID | None = None,
) -> None:
    """Écarte les offres encore actives, toutes ou celles d'un seul réparateur."""
    requete = (
        select(Offre)
        .where(Offre.demande_id == demande_id, Offre.statut.in_(STATUTS_ACTIFS))
        .execution_options(populate_existing=True)
    )
    if reparateur_id is not None:
        requete = requete.where(Offre.reparateur_id == reparateur_id)
    for offre in db.scalars(requete):
        if offre.id != sauf:
            offre.statut = StatutOffre.REFUSEE


def abandonner_les_complements(db: Session, demande_id: uuid.UUID) -> None:
    """Un litige tranché met fin aux travaux en plus restés sans réponse."""
    requete = (
        select(Devis)
        .where(
            Devis.demande_id == demande_id,
            Devis.type == TypeDevis.COMPLEMENTAIRE,
            Devis.statut == StatutDevis.ENVOYE,
        )
        .execution_options(populate_existing=True)
    )
    for devis in db.scalars(requete):
        devis.statut = StatutDevis.ANNULE
        devis.offre.statut = StatutOffre.REFUSEE
    chiffres = (
        select(Offre)
        .where(
            Offre.demande_id == demande_id,
            Offre.type == TypeOffre.COMPLEMENTAIRE,
            Offre.statut == StatutOffre.PROPOSEE,
        )
        .execution_options(populate_existing=True)
    )
    for offre in db.scalars(chiffres):
        offre.statut = StatutOffre.REFUSEE


def a_l_annulation(db: Session, demande_id: uuid.UUID) -> None:
    """Plus aucun devis à accepter, plus aucun réparateur concerné."""
    requete = (
        select(Devis)
        .where(
            Devis.demande_id == demande_id,
            Devis.statut.in_((StatutDevis.ENVOYE, StatutDevis.ACCEPTE)),
        )
        .execution_options(populate_existing=True)
    )
    for devis in db.scalars(requete):
        devis.statut = StatutDevis.ANNULE
    ecarter_les_offres(db, demande_id)
