"""Saisie manuelle des paiements, et correction d'une saisie erronée.

Chaque mouvement est borné par ce qui est réellement dû. Tout se fait sous le verrou de
la demande : deux saisies simultanées ne dépassent pas le montant à elles deux.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.capacites import est_interne
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.echanges.models import Phase, PieceJointe, TypePiece
from app.modules.factures import effets as factures
from app.modules.interventions.models import Intervention
from app.modules.paiements import soldes
from app.modules.paiements.models import (
    OBJETS_AU_REPARATEUR,
    OBJETS_DU_CLIENT,
    Objet,
    Paiement,
    Sens,
    StatutPaiement,
)
from app.modules.paiements.schemas import PaiementSaisie

MOTIF_ACOMPTE = "Acompte reçu"
# Tant qu'il n'y a pas de facture, tout versement du client est un acompte. Avant un
# devis accepté, rien n'est dû hors diagnostic : c'est alors lui qui se paie.
STATUTS_ACOMPTE = (
    Statut.EN_QUALIFICATION,
    Statut.DEVIS_ENVOYE,
    Statut.DEVIS_REFUSE,
    Statut.ACCEPTEE,
    Statut.AFFECTEE,
    Statut.EN_COURS,
    Statut.PREUVES_ENVOYEES,
    Statut.VALIDEE,
    Statut.EN_LITIGE,
)
# ANNULEE : des frais d'annulation supérieurs à ce qui avait été versé.
STATUTS_SOLDE = (Statut.FACTUREE, Statut.ANNULEE)


def _reference_utilisee() -> ErreurMetier:
    return ErreurMetier(
        409, "reference_deja_utilisee", "Cette référence est déjà celle d'un autre paiement"
    )


def _deja_saisi(db: Session, demande_id: uuid.UUID, saisie: PaiementSaisie) -> Paiement | None:
    paiement = db.scalar(
        select(Paiement).where(
            Paiement.reference_externe == saisie.reference_externe,
            Paiement.statut == StatutPaiement.CONFIRME,
        )
    )
    if paiement and (
        paiement.demande_id,
        paiement.objet,
        paiement.montant,
        paiement.reparateur_id,
    ) != (demande_id, saisie.objet, saisie.montant, saisie.reparateur_id):
        raise _reference_utilisee()
    return paiement


def _verifier_versement_du_client(db: Session, demande: Demande, saisie: PaiementSaisie) -> None:
    solde = soldes.solde_client(db, demande)
    if saisie.objet == Objet.ACOMPTE:
        if demande.statut not in STATUTS_ACOMPTE or solde.du == 0:
            raise ErreurMetier(
                409,
                "acompte_non_attendu",
                "Un acompte suit l'accord du client, sur un devis ou un diagnostic",
            )
    elif demande.statut not in STATUTS_SOLDE or solde.reste == 0:
        raise ErreurMetier(409, "solde_non_attendu", "Aucun solde n'est attendu sur ce dossier")
    if saisie.montant > solde.reste:
        raise ErreurMetier(
            409,
            "montant_excessif",
            f"Les versements dépasseraient le montant dû : il reste {solde.reste} F",
        )


def _verifier_remboursement(db: Session, demande: Demande, saisie: PaiementSaisie) -> None:
    trop_percu = soldes.solde_client(db, demande).trop_percu
    if saisie.montant > trop_percu:
        raise ErreurMetier(
            409, "remboursement_excessif", f"Le montant à rembourser est de {trop_percu} F"
        )


def _verifier_justificatif(db: Session, demande: Demande, saisie: PaiementSaisie) -> None:
    """Une photo du reçu, envoyée par ce réparateur pour ce dossier ou dans son fil."""
    piece = db.get(PieceJointe, saisie.justificatif_id)
    valable = False
    if piece and piece.demande_id == demande.id and piece.type == TypePiece.PHOTO:
        if piece.phase == Phase.JUSTIFICATIF:
            mission = db.get_one(Intervention, piece.intervention_id)
            valable = mission.reparateur_id == saisie.reparateur_id
        elif piece.message is not None:
            valable = piece.message.reparateur_id == saisie.reparateur_id
    if not valable:
        raise ErreurMetier(
            422, "justificatif_invalide", "Ce fichier n'est pas un reçu de ce réparateur"
        )


def exiger_hors_litige(demande: Demande) -> None:
    if demande.statut == Statut.EN_LITIGE:
        raise ErreurMetier(
            409, "paiement_suspendu", "Un litige est ouvert : le trancher avant de payer"
        )


def _verifier_versement_au_reparateur(
    db: Session, demande: Demande, saisie: PaiementSaisie
) -> None:
    """RG10 : les matériaux sur justificatif, la main-d'œuvre après la validation."""
    exiger_hors_litige(demande)
    solde = soldes.solde_reparateur(db, demande, saisie.reparateur_id)
    materiaux = saisie.objet == Objet.MATERIAUX
    exigible = solde.materiaux_exigibles if materiaux else solde.main_oeuvre_exigible
    if saisie.montant > exigible:
        nature = "matériaux" if materiaux else "main-d'œuvre"
        raise ErreurMetier(
            409, "montant_non_du", f"Au plus {exigible} F de {nature} peuvent être versés"
        )
    if materiaux:
        _verifier_justificatif(db, demande, saisie)


def _passer_a_acceptee_si_lacompte_suffit(
    db: Session, demande: Demande, admin: Utilisateur
) -> None:
    """T04."""
    if demande.statut != Statut.DEVIS_ENVOYE:
        return
    devis = db.scalars(
        select(Devis).where(
            Devis.demande_id == demande.id,
            Devis.type == TypeDevis.INITIAL,
            Devis.statut == StatutDevis.ACCEPTE,
        )
    ).one_or_none()
    if devis and soldes.solde_client(db, demande).net >= devis.acompte:
        etats.changer_statut(
            db, demande.id, Statut.ACCEPTEE, Acteur.SYSTEME, admin.id, MOTIF_ACOMPTE
        )


def enregistrer(
    db: Session, demande_id: uuid.UUID, saisie: PaiementSaisie, admin: Utilisateur
) -> tuple[Paiement, bool]:
    """Renvoie (paiement, créé). Une référence déjà saisie à l'identique n'ajoute rien."""
    demande = etats.verrouiller_demande(db, demande_id)
    existant = _deja_saisi(db, demande_id, saisie)
    if existant:
        return existant, False

    if saisie.objet in OBJETS_DU_CLIENT:
        _verifier_versement_du_client(db, demande, saisie)
    elif saisie.objet in OBJETS_AU_REPARATEUR:
        _verifier_versement_au_reparateur(db, demande, saisie)
    else:
        _verifier_remboursement(db, demande, saisie)

    paiement = Paiement(
        demande_id=demande_id,
        sens=Sens.ENTRANT if saisie.objet in OBJETS_DU_CLIENT else Sens.SORTANT,
        enregistre_par=admin.id,
        **saisie.model_dump(),
    )
    db.add(paiement)
    try:
        db.flush()
    except IntegrityError as erreur:  # même référence saisie au même instant ailleurs
        db.rollback()
        raise _reference_utilisee() from erreur
    if saisie.objet in OBJETS_DU_CLIENT:
        _passer_a_acceptee_si_lacompte_suffit(db, demande, admin)
        factures.suivre_le_paiement(db, demande, admin.id)
    db.commit()
    return paiement, True


def annuler(
    db: Session, demande_id: uuid.UUID, paiement_id: uuid.UUID, motif: str, admin: Utilisateur
) -> Paiement:
    """Corrige une saisie erronée. La ligne reste, avec son motif."""
    demande = etats.verrouiller_demande(db, demande_id)
    paiement = db.scalar(
        select(Paiement)
        .where(Paiement.id == paiement_id, Paiement.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if paiement is None:
        raise ErreurMetier(404, "paiement_introuvable", "Paiement introuvable")
    if paiement.statut == StatutPaiement.ANNULE:  # renvoi après une coupure
        return paiement
    if paiement.sens == Sens.ENTRANT:
        if soldes.solde_client(db, demande).net < paiement.montant:
            raise ErreurMetier(
                409,
                "remboursement_a_annuler",
                "Un remboursement dépend de ce versement : l'annuler d'abord",
            )
    paiement.statut = StatutPaiement.ANNULE
    paiement.annule_le = maintenant()
    paiement.annule_par = admin.id
    paiement.annulation_motif = motif
    db.flush()
    factures.suivre_le_paiement(db, demande, admin.id, motif)
    db.commit()
    return paiement


def lister(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> list[Paiement]:
    demandes.demande_accessible(db, demande_id, utilisateur)
    requete = (
        select(Paiement)
        .where(Paiement.demande_id == demande_id)
        .order_by(Paiement.cree_le, Paiement.id)
    )
    if not est_interne(utilisateur):
        # Jamais ce que BARA'CHAP verse au réparateur (RG7).
        requete = requete.where(
            Paiement.objet.not_in(OBJETS_AU_REPARATEUR),
            Paiement.statut == StatutPaiement.CONFIRME,
        )
    return list(db.scalars(requete))
