"""Tableaux de bord : séries des six derniers mois et compteurs.

Abidjan vit à l'heure UTC toute l'année : les mois se découpent en UTC.
"""

import uuid
from datetime import UTC, datetime

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.modules.activite.schemas import (
    ActiviteClient,
    ActiviteEquipe,
    ActivitePrestataire,
    MoisClient,
    MoisEquipe,
    MoisPrestataire,
    MonActivite,
)
from app.modules.comptes.models import MembreEntreprise, Utilisateur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis.models import Devis, StatutDevis
from app.modules.interventions.models import Intervention
from app.modules.reparateurs.models import Reparateur, StatutReparateur

NB_MOIS = 6
STATUTS_TERMINES = (Statut.VALIDEE, Statut.FACTUREE, Statut.CLOTUREE)
STATUTS_ARRETES = (*STATUTS_TERMINES, Statut.ANNULEE)


def derniers_mois(nombre: int = NB_MOIS) -> tuple[list[str], datetime]:
    """Les mois « AAAA-MM » du plus ancien au mois en cours, et le début du plus ancien."""
    ici = maintenant().astimezone(UTC)
    annee, mois = ici.year, ici.month
    liste = []
    for _ in range(nombre):
        liste.append(f"{annee:04d}-{mois:02d}")
        annee, mois = (annee - 1, 12) if mois == 1 else (annee, mois - 1)
    liste.reverse()
    premier_annee, premier_mois = map(int, liste[0].split("-"))
    return liste, datetime(premier_annee, premier_mois, 1, tzinfo=UTC)


def _par_mois(
    db: Session,
    date: ColumnElement,
    valeur: ColumnElement,
    debut: datetime,
    *conditions: ColumnElement,
    joindre: tuple | None = None,
) -> dict[str, int]:
    mois = func.to_char(func.timezone("UTC", date), "YYYY-MM")
    requete = select(mois, valeur).where(date >= debut, *conditions).group_by(mois)
    if joindre is not None:
        requete = requete.join(*joindre)
    return {ligne[0]: int(ligne[1] or 0) for ligne in db.execute(requete)}


def _total(db: Session, valeur: ColumnElement, *conditions: ColumnElement) -> int:
    return int(db.scalar(select(valeur).where(*conditions)) or 0)


# Côté client


def _devis_acceptes(entreprises: list[uuid.UUID]) -> tuple[ColumnElement, ...]:
    return (Devis.statut == StatutDevis.ACCEPTE, Demande.entreprise_id.in_(entreprises))


def activite_client(db: Session, entreprises: list[uuid.UUID]) -> ActiviteClient:
    mois, debut = derniers_mois()
    demandes = _par_mois(
        db, Demande.cree_le, func.count(), debut, Demande.entreprise_id.in_(entreprises)
    )
    depenses = _par_mois(
        db,
        Devis.repondu_le,
        func.sum(Devis.prix_client),
        debut,
        *_devis_acceptes(entreprises),
        joindre=(Demande, Demande.id == Devis.demande_id),
    )
    des_miennes = Demande.entreprise_id.in_(entreprises)
    return ActiviteClient(
        series=[
            MoisClient(mois=m, demandes=demandes.get(m, 0), depenses=depenses.get(m, 0))
            for m in mois
        ],
        demandes_en_cours=_total(
            db, func.count(Demande.id), des_miennes, Demande.statut.not_in(STATUTS_ARRETES)
        ),
        demandes_terminees=_total(
            db, func.count(Demande.id), des_miennes, Demande.statut.in_(STATUTS_TERMINES)
        ),
        depenses_total=int(
            db.scalar(
                select(func.sum(Devis.prix_client))
                .join(Demande, Demande.id == Devis.demande_id)
                .where(*_devis_acceptes(entreprises))
            )
            or 0
        ),
    )


# Côté prestataire


def activite_prestataire(db: Session, reparateur_id: uuid.UUID) -> ActivitePrestataire:
    mois, debut = derniers_mois()
    les_siennes = Intervention.reparateur_id == reparateur_id
    non_annulee = Intervention.annulee_le.is_(None)
    validee = Intervention.validee_le.is_not(None)
    missions = _par_mois(
        db, Intervention.affectee_le, func.count(), debut, les_siennes, non_annulee
    )
    gains = _par_mois(
        db,
        Intervention.validee_le,
        func.sum(Intervention.cout_main_oeuvre),
        debut,
        les_siennes,
        non_annulee,
    )
    return ActivitePrestataire(
        series=[
            MoisPrestataire(mois=m, missions=missions.get(m, 0), gains=gains.get(m, 0))
            for m in mois
        ],
        missions_en_cours=_total(
            db, func.count(Intervention.id), les_siennes, non_annulee, ~validee
        ),
        missions_terminees=_total(
            db, func.count(Intervention.id), les_siennes, non_annulee, validee
        ),
        gains_total=_total(
            db, func.sum(Intervention.cout_main_oeuvre), les_siennes, non_annulee, validee
        ),
    )


def mon_activite(db: Session, utilisateur: Utilisateur) -> MonActivite:
    """Client s'il appartient à une entreprise, prestataire s'il a une fiche : les deux à la
    fois sont possibles. Le personnel n'a ni l'un ni l'autre."""
    entreprises = list(
        db.scalars(
            select(MembreEntreprise.entreprise_id).where(
                MembreEntreprise.utilisateur_id == utilisateur.id
            )
        )
    )
    activite = MonActivite()
    if entreprises:
        activite.client = activite_client(db, entreprises)
    if db.get(Reparateur, utilisateur.id) is not None:
        activite.prestataire = activite_prestataire(db, utilisateur.id)
    return activite


# Côté équipe


def activite_equipe(db: Session) -> ActiviteEquipe:
    mois, debut = derniers_mois()
    demandes = _par_mois(db, Demande.cree_le, func.count(), debut)
    terminees = _par_mois(
        db,
        Intervention.validee_le,
        func.count(),
        debut,
        Intervention.annulee_le.is_(None),
    )
    volume = _par_mois(
        db,
        Devis.repondu_le,
        func.sum(Devis.prix_client),
        debut,
        Devis.statut == StatutDevis.ACCEPTE,
    )
    return ActiviteEquipe(
        series=[
            MoisEquipe(
                mois=m,
                demandes_creees=demandes.get(m, 0),
                interventions_terminees=terminees.get(m, 0),
                volume=volume.get(m, 0),
            )
            for m in mois
        ],
        prestataires_a_examiner=_total(
            db,
            func.count(Reparateur.utilisateur_id),
            Reparateur.statut == StatutReparateur.A_EXAMINER,
        ),
        demandes_a_traiter=_total(db, func.count(Demande.id), Demande.statut == Statut.NOUVELLE),
    )
