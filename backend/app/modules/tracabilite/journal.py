"""Le journal des actions : changements de statut et mouvements d'argent, du plus récent au plus
ancien. Chaque source est lue avant une date ; on fusionne, puis on coupe à la taille voulue."""

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.modules.comptes.models import Utilisateur
from app.modules.demandes.models import Demande, JournalStatut
from app.modules.paiements.models import Paiement, Retenue
from app.modules.tracabilite.schemas import EntreeJournal, GenreEntree, PageJournal


def lire(db: Session, avant: datetime | None, limite: int) -> PageJournal:
    entrees = [
        *_statuts(db, avant, limite),
        *_paiements(db, avant, limite),
        *_annulations(db, avant, limite),
        *_retenues(db, avant, limite),
    ]
    entrees.sort(key=lambda e: e.quand, reverse=True)
    page = entrees[:limite]
    # Une entrée de plus existe peut-être : la page suivante repart de la dernière date montrée.
    suivant = page[-1].quand if len(entrees) > limite else None
    return PageJournal(entrees=page, suivant=suivant)


def _avant(colonne, avant: datetime | None):
    return colonne < avant if avant else colonne.is_not(None)


def _statuts(db: Session, avant: datetime | None, limite: int) -> list[EntreeJournal]:
    lignes = db.execute(
        select(JournalStatut, Demande.reference, Utilisateur.nom)
        .join(Demande, Demande.id == JournalStatut.demande_id)
        .outerjoin(Utilisateur, Utilisateur.id == JournalStatut.auteur_id)
        .where(_avant(JournalStatut.cree_le, avant))
        .order_by(JournalStatut.cree_le.desc())
        .limit(limite + 1)
    ).all()
    return [
        EntreeJournal(
            quand=j.cree_le,
            genre=GenreEntree.STATUT,
            auteur_nom=nom,
            demande_id=j.demande_id,
            demande_reference=ref,
            ancien_statut=j.ancien_statut,
            nouveau_statut=j.nouveau_statut,
            motif=j.motif,
        )
        for j, ref, nom in lignes
    ]


def _paiements(db: Session, avant: datetime | None, limite: int) -> list[EntreeJournal]:
    lignes = db.execute(
        select(Paiement, Demande.reference, Utilisateur.nom)
        .join(Demande, Demande.id == Paiement.demande_id)
        .join(Utilisateur, Utilisateur.id == Paiement.enregistre_par)
        .where(_avant(Paiement.cree_le, avant))
        .order_by(Paiement.cree_le.desc())
        .limit(limite + 1)
    ).all()
    return [
        EntreeJournal(
            quand=p.cree_le,
            genre=GenreEntree.PAIEMENT,
            auteur_nom=nom,
            demande_id=p.demande_id,
            demande_reference=ref,
            sens=p.sens,
            objet=p.objet,
            montant=p.montant,
            moyen=p.moyen,
        )
        for p, ref, nom in lignes
    ]


def _annulations(db: Session, avant: datetime | None, limite: int) -> list[EntreeJournal]:
    auteur = aliased(Utilisateur)
    lignes = db.execute(
        select(Paiement, Demande.reference, auteur.nom)
        .join(Demande, Demande.id == Paiement.demande_id)
        .outerjoin(auteur, auteur.id == Paiement.annule_par)
        .where(Paiement.annule_le.is_not(None), _avant(Paiement.annule_le, avant))
        .order_by(Paiement.annule_le.desc())
        .limit(limite + 1)
    ).all()
    return [
        EntreeJournal(
            quand=p.annule_le,
            genre=GenreEntree.ANNULATION_PAIEMENT,
            auteur_nom=nom,
            demande_id=p.demande_id,
            demande_reference=ref,
            sens=p.sens,
            objet=p.objet,
            montant=p.montant,
            moyen=p.moyen,
            motif=p.annulation_motif,
        )
        for p, ref, nom in lignes
    ]


def _retenues(db: Session, avant: datetime | None, limite: int) -> list[EntreeJournal]:
    lignes = db.execute(
        select(Retenue, Demande.reference, Utilisateur.nom)
        .join(Demande, Demande.id == Retenue.demande_id)
        .join(Utilisateur, Utilisateur.id == Retenue.cree_par)
        .where(_avant(Retenue.cree_le, avant))
        .order_by(Retenue.cree_le.desc())
        .limit(limite + 1)
    ).all()
    return [
        EntreeJournal(
            quand=r.cree_le,
            genre=GenreEntree.RETENUE,
            auteur_nom=nom,
            demande_id=r.demande_id,
            demande_reference=ref,
            montant=r.montant,
            motif=r.motif,
        )
        for r, ref, nom in lignes
    ]
