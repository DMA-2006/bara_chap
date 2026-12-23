"""Retenues sur les paiements d'un réparateur (RG13), et leur prélèvement.

Une retenue dit ce qu'il doit ; une imputation prélève une partie de ce total sur ce qui
lui est dû pour un dossier. Rien ne se prélève au-delà de ce qui reste à retenir.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import verrouiller
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.paiements import service, soldes
from app.modules.paiements.models import Imputation, Retenue
from app.modules.paiements.schemas import ImputationSaisie, RetenueSaisie
from app.modules.reparateurs.models import Reparateur


def _verrouiller_les_retenues(db: Session, reparateur_id: uuid.UUID) -> None:
    verrouiller(db, f"retenues:{reparateur_id}")


def _cle_reutilisee() -> ErreurMetier:
    return ErreurMetier(409, "cle_envoi_reutilisee", "Cette clé d'envoi a déjà servi ailleurs")


def _exiger_reparateur(db: Session, reparateur_id: uuid.UUID) -> None:
    if db.get(Reparateur, reparateur_id) is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")


def _deja_saisie(db: Session, modele, auteur_id: uuid.UUID, cle_envoi: uuid.UUID, attendu: tuple):
    """La retenue ou l'imputation déjà reçue avec cette clé, si elle dit la même chose."""
    existante = db.scalar(
        select(modele).where(modele.cree_par == auteur_id, modele.cle_envoi == cle_envoi)
    )
    if (
        existante
        and (
            existante.reparateur_id,
            existante.demande_id,
            existante.montant,
        )
        != attendu
    ):
        raise _cle_reutilisee()
    return existante


def creer(
    db: Session, reparateur_id: uuid.UUID, saisie: RetenueSaisie, admin: Utilisateur
) -> tuple[Retenue, bool]:
    _exiger_reparateur(db, reparateur_id)
    _verrouiller_les_retenues(db, reparateur_id)
    attendu = (reparateur_id, saisie.demande_id, saisie.montant)
    existante = _deja_saisie(db, Retenue, admin.id, saisie.cle_envoi, attendu)
    if existante:
        return existante, False
    visite = soldes.visite_faite(db, saisie.demande_id)
    concerne = (visite is not None and visite.reparateur_id == reparateur_id) or any(
        i.reparateur_id == reparateur_id for i in soldes.interventions_de(db, saisie.demande_id)
    )
    if not concerne:
        raise ErreurMetier(
            409, "reparateur_etranger_au_dossier", "Ce réparateur n'a pas travaillé sur ce dossier"
        )
    retenue = Retenue(reparateur_id=reparateur_id, cree_par=admin.id, **saisie.model_dump())
    db.add(retenue)
    db.commit()
    return retenue, True


def annuler(db: Session, retenue_id: uuid.UUID, motif: str) -> Retenue:
    retenue = db.get(Retenue, retenue_id)
    if retenue is None:
        raise ErreurMetier(404, "retenue_introuvable", "Retenue introuvable")
    _verrouiller_les_retenues(db, retenue.reparateur_id)
    db.refresh(retenue)
    if retenue.annulee_le:
        return retenue
    if soldes.solde_des_retenues(db, retenue.reparateur_id) < retenue.montant:
        raise ErreurMetier(
            409,
            "retenue_deja_prelevee",
            "Une partie est déjà prélevée : annuler d'abord l'imputation",
        )
    retenue.annulee_le = maintenant()
    retenue.annulation_motif = motif
    db.commit()
    return retenue


def du_reparateur(db: Session, reparateur_id: uuid.UUID) -> tuple[list, list]:
    _exiger_reparateur(db, reparateur_id)

    def toutes(modele) -> list:
        requete = select(modele).where(modele.reparateur_id == reparateur_id)
        return list(db.scalars(requete.order_by(modele.cree_le, modele.id)))

    return toutes(Retenue), toutes(Imputation)


def imputer(
    db: Session, demande_id: uuid.UUID, saisie: ImputationSaisie, admin: Utilisateur
) -> tuple[Imputation, bool]:
    """Prélève sur la main-d'œuvre due pour ce dossier."""
    demande = etats.verrouiller_demande(db, demande_id)
    _verrouiller_les_retenues(db, saisie.reparateur_id)
    attendu = (saisie.reparateur_id, demande_id, saisie.montant)
    existante = _deja_saisie(db, Imputation, admin.id, saisie.cle_envoi, attendu)
    if existante:
        return existante, False
    service.exiger_hors_litige(demande)
    exigible = soldes.solde_reparateur(db, demande, saisie.reparateur_id).main_oeuvre_exigible
    if saisie.montant > exigible:
        raise ErreurMetier(
            409, "montant_non_du", f"Au plus {exigible} F de main-d'œuvre restent à verser"
        )
    a_retenir = soldes.solde_des_retenues(db, saisie.reparateur_id)
    if saisie.montant > a_retenir:
        raise ErreurMetier(409, "retenue_insuffisante", f"Il ne reste que {a_retenir} F à retenir")
    imputation = Imputation(demande_id=demande_id, cree_par=admin.id, **saisie.model_dump())
    db.add(imputation)
    db.commit()
    return imputation, True


def annuler_imputation(db: Session, demande_id: uuid.UUID, imputation_id: uuid.UUID) -> Imputation:
    etats.verrouiller_demande(db, demande_id)
    imputation = db.scalar(
        select(Imputation)
        .where(Imputation.id == imputation_id, Imputation.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if imputation is None:
        raise ErreurMetier(404, "imputation_introuvable", "Imputation introuvable")
    if imputation.annulee_le is None:
        _verrouiller_les_retenues(db, imputation.reparateur_id)
        imputation.annulee_le = maintenant()
        db.commit()
    return imputation
