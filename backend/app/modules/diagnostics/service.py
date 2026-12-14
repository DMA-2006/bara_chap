"""Proposer, accepter, programmer et constater la visite de diagnostic.

Comme pour les devis, chaque action se fait sous le verrou de la demande.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.capacites import est_interne
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.models import Demande, Statut
from app.modules.diagnostics import effets
from app.modules.diagnostics.models import Diagnostic, StatutDiagnostic
from app.modules.diagnostics.schemas import (
    DiagnosticClient,
    DiagnosticInterne,
    Planification,
    VisiteReparateur,
)
from app.modules.interventions.schemas import Lieu
from app.modules.offres.acces import consultation_active
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres
from app.modules.reparateurs.models import Reparateur


def _introuvable() -> ErreurMetier:
    return ErreurMetier(404, "diagnostic_introuvable", "Diagnostic introuvable")


def _mauvais_moment(message: str) -> ErreurMetier:
    return ErreurMetier(409, "transition_interdite", message)


def _exiger_en_qualification(demande: Demande) -> None:
    if demande.statut != Statut.EN_QUALIFICATION:
        raise _mauvais_moment("Le diagnostic se fait pendant la qualification de la demande")


def _verrouille(
    db: Session, demande_id: uuid.UUID, diagnostic_id: uuid.UUID
) -> tuple[Demande, Diagnostic]:
    demande = etats.verrouiller_demande(db, demande_id)
    diagnostic = db.scalar(
        select(Diagnostic)
        .where(Diagnostic.id == diagnostic_id, Diagnostic.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if diagnostic is None:
        raise _introuvable()
    return demande, diagnostic


def proposer(db: Session, demande_id: uuid.UUID, auteur: Utilisateur) -> tuple[Diagnostic, bool]:
    """Renvoie (diagnostic, créé)."""
    demande = etats.verrouiller_demande(db, demande_id)
    existant = effets.actif(db, demande_id)
    if existant and existant.statut == StatutDiagnostic.PROPOSE:  # renvoi après une coupure
        return existant, False
    _exiger_en_qualification(demande)
    if existant:
        raise ErreurMetier(409, "diagnostic_existant", "Cette demande a déjà un diagnostic")
    prix = parametres.lire(db, parametres.Cle.DIAGNOSTIC_PRIX_CLIENT)
    part = parametres.lire(db, parametres.Cle.DIAGNOSTIC_PART_REPARATEUR)
    if not 0 < part < prix:
        raise ErreurMetier(
            409,
            "diagnostic_non_configure",
            "Régler d'abord le prix du diagnostic et la part du réparateur, plus petite",
        )
    diagnostic = Diagnostic(
        demande=demande,
        reparateur=None,
        prix_client=prix,
        part_reparateur=part,
        propose_par=auteur.id,
    )
    db.add(diagnostic)
    db.commit()
    return diagnostic, True


def repondre(
    db: Session,
    demande_id: uuid.UUID,
    diagnostic_id: uuid.UUID,
    client: Utilisateur,
    accord: bool,
) -> Diagnostic:
    """Le client accepte le prix avant la visite, ou refuse et ne doit rien."""
    demandes.demande_accessible(db, demande_id, client)
    demande, diagnostic = _verrouille(db, demande_id, diagnostic_id)
    voulu = StatutDiagnostic.ACCEPTE if accord else StatutDiagnostic.REFUSE
    deja = diagnostic.statut == voulu or (
        accord and diagnostic.statut in (StatutDiagnostic.PLANIFIE, StatutDiagnostic.REALISE)
    )
    if deja:
        return diagnostic
    _exiger_en_qualification(demande)
    if diagnostic.statut != StatutDiagnostic.PROPOSE:
        raise ErreurMetier(409, "diagnostic_clos", "Ce diagnostic n'attend plus de réponse")
    diagnostic.statut = voulu
    diagnostic.repondu_le = maintenant()
    db.commit()
    return diagnostic


def planifier(
    db: Session,
    demande_id: uuid.UUID,
    diagnostic_id: uuid.UUID,
    donnees: Planification,
    auteur: Utilisateur,
) -> Diagnostic:
    """Envoie un réparateur, ou change le réparateur ou le créneau avant la visite."""
    demande, diagnostic = _verrouille(db, demande_id, diagnostic_id)
    _exiger_en_qualification(demande)
    if diagnostic.statut not in (StatutDiagnostic.ACCEPTE, StatutDiagnostic.PLANIFIE):
        raise _mauvais_moment("Seul un diagnostic accepté, pas encore fait, se programme")
    if soldes.solde_client(db, demande).net < diagnostic.prix_client:
        raise ErreurMetier(
            409,
            "diagnostic_impaye",
            f"Les {diagnostic.prix_client} F du diagnostic ne sont pas encaissés",
        )
    reparateur = db.get(Reparateur, donnees.reparateur_id)
    if reparateur is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    if not reparateur.en_regle:
        raise ErreurMetier(409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif")
    # Consulté : il a la description et le fil pour rendre compte, puis chiffrer.
    if not consultation_active(db, demande_id, reparateur.utilisateur_id):
        raise ErreurMetier(
            409, "reparateur_non_consulte", "Consulter d'abord ce réparateur sur la demande"
        )
    if not reparateur.a_une_photo:
        raise ErreurMetier(
            409,
            "photo_manquante",
            "Ajouter la photo du réparateur : le client la voit avant sa venue",
        )
    if not demande.localisee:
        raise ErreurMetier(
            409, "localisation_manquante", "Le lieu et le contact sur place manquent"
        )
    if donnees.creneau_fin <= maintenant():
        raise ErreurMetier(422, "creneau_passe", "Ce créneau est déjà passé")
    diagnostic.statut = StatutDiagnostic.PLANIFIE
    diagnostic.reparateur = reparateur
    diagnostic.creneau_debut = donnees.creneau_debut
    diagnostic.creneau_fin = donnees.creneau_fin
    diagnostic.planifie_par = auteur.id
    db.commit()
    return diagnostic


def _constater(db: Session, demande: Demande, diagnostic: Diagnostic) -> None:
    if diagnostic.statut == StatutDiagnostic.REALISE:  # renvoi après une coupure
        return
    _exiger_en_qualification(demande)
    if diagnostic.statut != StatutDiagnostic.PLANIFIE:
        raise _mauvais_moment("Aucune visite n'est programmée")
    if maintenant() < diagnostic.creneau_debut:
        raise ErreurMetier(
            409, "visite_pas_commencee", "La visite se constate à partir de son créneau"
        )
    diagnostic.statut = StatutDiagnostic.REALISE
    diagnostic.realise_le = maintenant()
    db.commit()


def realiser(db: Session, demande_id: uuid.UUID, diagnostic_id: uuid.UUID) -> Diagnostic:
    """Par le personnel, par exemple si le client était absent au rendez-vous."""
    demande, diagnostic = _verrouille(db, demande_id, diagnostic_id)
    _constater(db, demande, diagnostic)
    return diagnostic


def annuler(db: Session, demande_id: uuid.UUID, diagnostic_id: uuid.UUID, motif: str) -> Diagnostic:
    """Avant la visite. Un versement déjà reçu apparaît comme à rembourser."""
    demande, diagnostic = _verrouille(db, demande_id, diagnostic_id)
    if diagnostic.statut == StatutDiagnostic.ANNULE:
        return diagnostic
    _exiger_en_qualification(demande)
    if diagnostic.statut not in (
        StatutDiagnostic.PROPOSE,
        StatutDiagnostic.ACCEPTE,
        StatutDiagnostic.PLANIFIE,
    ):
        raise _mauvais_moment("Une visite faite ou refusée ne s'annule pas")
    effets.annuler(diagnostic, motif)
    db.commit()
    return diagnostic


# Lectures


def lister(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> list[Diagnostic]:
    demandes.demande_accessible(db, demande_id, utilisateur)
    return list(
        db.scalars(
            select(Diagnostic)
            .where(Diagnostic.demande_id == demande_id)
            .order_by(Diagnostic.propose_le, Diagnostic.id)
        )
    )


def accessible(
    db: Session, demande_id: uuid.UUID, diagnostic_id: uuid.UUID, utilisateur: Utilisateur
) -> Diagnostic:
    demandes.demande_accessible(db, demande_id, utilisateur)
    diagnostic = db.get(Diagnostic, diagnostic_id)
    if diagnostic is None or diagnostic.demande_id != demande_id:
        raise _introuvable()
    return diagnostic


def vue(db: Session, diagnostic: Diagnostic, utilisateur: Utilisateur):
    """Vue du client ou du personnel."""
    reparateur = diagnostic.reparateur
    net = soldes.solde_client(db, diagnostic.demande).net
    champs = dict(
        id=diagnostic.id,
        demande_id=diagnostic.demande_id,
        statut=diagnostic.statut,
        prix_client=diagnostic.prix_client,
        paye=diagnostic.statut in soldes.DIAGNOSTICS_DUS and net >= diagnostic.prix_client,
        propose_le=diagnostic.propose_le,
        creneau_debut=diagnostic.creneau_debut,
        creneau_fin=diagnostic.creneau_fin,
        realise_le=diagnostic.realise_le,
        reparateur_nom=reparateur.nom if reparateur else None,
        a_une_photo=bool(reparateur and reparateur.a_une_photo),
    )
    if not est_interne(utilisateur):
        return DiagnosticClient(**champs)
    return DiagnosticInterne(
        **champs,
        part_reparateur=diagnostic.part_reparateur,
        reparateur_id=diagnostic.reparateur_id,
        propose_par=diagnostic.propose_par,
        repondu_le=diagnostic.repondu_le,
        planifie_par=diagnostic.planifie_par,
        annulation_motif=diagnostic.annulation_motif,
    )


# Réparateur


def vue_visite(diagnostic: Diagnostic) -> VisiteReparateur:
    # Chaque champ est choisi ici : rien d'autre ne sort vers le réparateur.
    demande = diagnostic.demande
    lieu = None
    if diagnostic.statut == StatutDiagnostic.PLANIFIE:
        lieu = Lieu(
            entreprise_nom=demande.entreprise_nom,
            adresse=demande.adresse,
            latitude=demande.latitude,
            longitude=demande.longitude,
            contact_nom=demande.contact_nom,
            contact_telephone=demande.contact_telephone,
        )
    return VisiteReparateur(
        id=diagnostic.id,
        demande_id=demande.id,
        reference=demande.reference,
        categorie=demande.categorie,
        urgence=demande.urgence,
        commune=demande.commune,
        statut=diagnostic.statut,
        creneau_debut=diagnostic.creneau_debut,
        creneau_fin=diagnostic.creneau_fin,
        realise_le=diagnostic.realise_le,
        lieu=lieu,
        montant_visite=diagnostic.part_reparateur,
    )


def mes_visites(db: Session, reparateur: Utilisateur, limite: int, decalage: int) -> list:
    fiche = db.get(Reparateur, reparateur.id)
    if fiche is None or not fiche.en_regle:
        return []
    return list(
        db.scalars(
            select(Diagnostic)
            .where(Diagnostic.reparateur_id == reparateur.id)
            .order_by(Diagnostic.creneau_debut.desc(), Diagnostic.id)
            .limit(limite)
            .offset(decalage)
        )
    )


def ma_visite(db: Session, reparateur: Utilisateur, diagnostic_id: uuid.UUID) -> Diagnostic:
    """Celle d'un autre réparateur est « introuvable »."""
    diagnostic = db.get(Diagnostic, diagnostic_id)
    if (
        diagnostic is None
        or diagnostic.reparateur_id != reparateur.id
        or not diagnostic.reparateur.en_regle
    ):
        raise _introuvable()
    return diagnostic


def realiser_ma_visite(db: Session, reparateur: Utilisateur, diagnostic_id: uuid.UUID):
    diagnostic = ma_visite(db, reparateur, diagnostic_id)
    demande = etats.verrouiller_demande(db, diagnostic.demande_id)
    db.refresh(diagnostic)  # relu après le verrou
    ma_visite(db, reparateur, diagnostic_id)
    _constater(db, demande, diagnostic)
    return diagnostic
