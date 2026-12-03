"""Qui doit combien. Tout se calcule à partir des devis, des diagnostics, des paiements et
des retenues.

Aucun solde n'est enregistré : il ne peut pas diverger des mouvements. Ce module ne
dépend que des modèles, pour être utilisable partout.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.demandes.models import Annulation, Demande, JournalStatut, Statut
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.diagnostics.models import DUS as DIAGNOSTICS_DUS
from app.modules.diagnostics.models import Diagnostic, StatutDiagnostic
from app.modules.interventions.models import Intervention
from app.modules.paiements.models import (
    OBJETS_AU_REPARATEUR,
    Imputation,
    Objet,
    Paiement,
    Retenue,
    Sens,
    StatutPaiement,
)

# Pendant ces statuts, un réparateur affecté peut recevoir l'avance des matériaux.
MATERIAUX_AVANCABLES = (
    Statut.AFFECTEE,
    Statut.EN_COURS,
    Statut.PREUVES_ENVOYEES,
    Statut.VALIDEE,
    Statut.FACTUREE,
    Statut.CLOTUREE,
)


def _somme(db: Session, colonne, *conditions) -> int:
    return db.scalar(select(func.coalesce(func.sum(colonne), 0)).where(*conditions))


# Côté client


def _paiements_confirmes(demande_id: uuid.UUID, *conditions):
    return (
        Paiement.demande_id == demande_id,
        Paiement.statut == StatutPaiement.CONFIRME,
        *conditions,
    )


def encaisse(db: Session, demande_id: uuid.UUID) -> int:
    return _somme(
        db, Paiement.montant, *_paiements_confirmes(demande_id, Paiement.sens == Sens.ENTRANT)
    )


def rembourse(db: Session, demande_id: uuid.UUID) -> int:
    return _somme(
        db,
        Paiement.montant,
        *_paiements_confirmes(demande_id, Paiement.objet == Objet.REMBOURSEMENT),
    )


def total_des_devis(db: Session, demande_id: uuid.UUID) -> int:
    """Les devis acceptés : le prix convenu avec le client."""
    return _somme(
        db,
        Devis.prix_client,
        Devis.demande_id == demande_id,
        Devis.statut == StatutDevis.ACCEPTE,
    )


@dataclass(frozen=True)
class SoldeClient:
    du: int
    encaisse: int
    rembourse: int

    @property
    def net(self) -> int:
        return self.encaisse - self.rembourse

    @property
    def reste(self) -> int:
        return max(self.du - self.net, 0)

    @property
    def trop_percu(self) -> int:
        return max(self.net - self.du, 0)


def diagnostic_du(db: Session, demande_id: uuid.UUID) -> int:
    """Le prix de la visite acceptée par le client, faite ou à faire."""
    return _somme(
        db,
        Diagnostic.prix_client,
        Diagnostic.demande_id == demande_id,
        Diagnostic.statut.in_(DIAGNOSTICS_DUS),
    )


def du_par_le_client(db: Session, demande: Demande) -> int:
    if demande.statut == Statut.ANNULEE:
        annulation = db.get(Annulation, demande.id, populate_existing=True)
        return annulation.montant_retenu if annulation else 0
    # Un devis accepté comprend le diagnostic : ce qui a été versé pour lui s'en déduit.
    return total_des_devis(db, demande.id) or diagnostic_du(db, demande.id)


def solde_client(db: Session, demande: Demande) -> SoldeClient:
    return SoldeClient(
        du=du_par_le_client(db, demande),
        encaisse=encaisse(db, demande.id),
        rembourse=rembourse(db, demande.id),
    )


def encours(db: Session, entreprise_id: uuid.UUID) -> int:
    """RG12 : tout ce que l'entreprise s'est engagée à payer et n'a pas payé.

    Tant que l'acompte d'un devis accepté est attendu, on le suppose versé : le plafond
    porte sur ce que BARA'CHAP risque de ne pas encaisser après lui.
    """
    de_lentreprise = select(Demande.id).where(Demande.entreprise_id == entreprise_id)
    devis = db.execute(
        select(Devis.demande_id, Devis.type, Devis.prix_client, Devis.acompte).where(
            Devis.demande_id.in_(de_lentreprise), Devis.statut == StatutDevis.ACCEPTE
        )
    ).all()
    annulations = dict(
        db.execute(
            select(Annulation.demande_id, Annulation.montant_retenu).where(
                Annulation.demande_id.in_(de_lentreprise)
            )
        ).all()
    )
    mouvements = db.execute(
        select(Paiement.demande_id, Paiement.objet, func.sum(Paiement.montant))
        .where(
            Paiement.demande_id.in_(de_lentreprise),
            Paiement.statut == StatutPaiement.CONFIRME,
            Paiement.objet.not_in(OBJETS_AU_REPARATEUR),
        )
        .group_by(Paiement.demande_id, Paiement.objet)
    ).all()
    statuts = dict(
        db.execute(
            select(Demande.id, Demande.statut).where(Demande.entreprise_id == entreprise_id)
        ).all()
    )

    nets: dict[uuid.UUID, int] = {}
    for demande_id, objet, montant in mouvements:
        signe = -1 if objet == Objet.REMBOURSEMENT else 1
        nets[demande_id] = nets.get(demande_id, 0) + signe * montant
    dus: dict[uuid.UUID, int] = {}
    acomptes: dict[uuid.UUID, int] = {}
    for demande_id, type_devis, prix, acompte in devis:
        dus[demande_id] = dus.get(demande_id, 0) + prix
        if type_devis == TypeDevis.INITIAL:
            acomptes[demande_id] = acompte
    dus.update(annulations)

    total = 0
    for demande_id, du in dus.items():
        paye = nets.get(demande_id, 0)
        if statuts[demande_id] == Statut.DEVIS_ENVOYE:
            paye = max(paye, acomptes.get(demande_id, 0))
        total += max(du - paye, 0)
    return total


# Côté réparateur


@dataclass(frozen=True)
class SoldeReparateur:
    """Ce que BARA'CHAP doit à un réparateur pour un dossier."""

    reparateur_id: uuid.UUID
    # Matériaux et main-d'œuvre de la mission en cours, compléments acceptés compris.
    materiaux: int
    main_oeuvre: int
    indemnites: int
    # Diagnostic fait par un réparateur qui n'a pas obtenu les travaux.
    visite: int
    materiaux_payes: int
    main_oeuvre_payee: int
    retenu: int
    # La main-d'œuvre n'est due qu'après la validation.
    validee: bool
    materiaux_ouverts: bool

    @property
    def du(self) -> int:
        return self.materiaux + self.main_oeuvre + self.indemnites + self.visite

    @property
    def paye(self) -> int:
        return self.materiaux_payes + self.main_oeuvre_payee

    @property
    def reste(self) -> int:
        return max(self.du - self.paye - self.retenu, 0)

    @property
    def trop_verse(self) -> int:
        """Par exemple des matériaux avancés à un réparateur remplacé : à récupérer."""
        return max(self.paye + self.retenu - self.du, 0)

    @property
    def materiaux_exigibles(self) -> int:
        if not self.materiaux_ouverts:
            return 0
        return max(min(self.materiaux - self.materiaux_payes, self.reste), 0)

    @property
    def main_oeuvre_exigible(self) -> int:
        """Main-d'œuvre validée, visite et indemnités, moins ce qui est déjà réglé."""
        acquis = self.indemnites + self.visite + (self.main_oeuvre if self.validee else 0)
        return max(min(acquis - self.main_oeuvre_payee - self.retenu, self.reste), 0)


def _complements_acceptes(db: Session, intervention: Intervention) -> tuple[int, int]:
    """Coûts des compléments acceptés pendant cette mission : (main-d'œuvre, matériaux)."""
    devis = db.scalars(
        select(Devis).where(
            Devis.demande_id == intervention.demande_id,
            Devis.type == TypeDevis.COMPLEMENTAIRE,
            Devis.statut == StatutDevis.ACCEPTE,
        )
    )
    siens = [
        d
        for d in devis
        if d.offre.reparateur_id == intervention.reparateur_id
        and d.offre.sollicitee_le >= intervention.affectee_le
    ]
    return sum(d.cout_main_oeuvre for d in siens), sum(d.cout_materiaux for d in siens)


def cout_de_la_mission(db: Session, intervention: Intervention) -> tuple[int, int]:
    """(main-d'œuvre, matériaux) dus si la mission va à son terme."""
    main_oeuvre, materiaux = _complements_acceptes(db, intervention)
    return intervention.cout_main_oeuvre + main_oeuvre, intervention.cout_materiaux + materiaux


def interventions_de(db: Session, demande_id: uuid.UUID) -> list[Intervention]:
    return list(
        db.scalars(
            select(Intervention)
            .where(Intervention.demande_id == demande_id)
            .order_by(Intervention.affectee_le, Intervention.id)
            .execution_options(populate_existing=True)
        )
    )


def visite_faite(db: Session, demande_id: uuid.UUID) -> Diagnostic | None:
    return db.scalar(
        select(Diagnostic)
        .where(Diagnostic.demande_id == demande_id, Diagnostic.statut == StatutDiagnostic.REALISE)
        .execution_options(populate_existing=True)
    )


def visite_exigible_depuis(db: Session, demande: Demande, visite: Diagnostic) -> datetime | None:
    """Depuis quand la visite est à payer à part. None : pas encore, ou jamais.

    Elle est comprise dans le prix des travaux pour le réparateur qui les obtient. Elle se
    paie quand le client refuse le devis, quand le dossier s'arrête, ou quand les travaux
    vont à un autre.
    """
    if demande.statut in (Statut.DEVIS_REFUSE, Statut.ANNULEE):
        return db.scalar(
            select(func.max(JournalStatut.cree_le)).where(
                JournalStatut.demande_id == demande.id,
                JournalStatut.nouveau_statut == demande.statut,
            )
        )
    for mission in interventions_de(db, demande.id):
        if mission.annulee_le is None:
            return mission.affectee_le if mission.reparateur_id != visite.reparateur_id else None
    # Accord donné, personne d'affecté : le devis dit à qui iront les travaux.
    accord = db.scalar(
        select(Devis)
        .where(
            Devis.demande_id == demande.id,
            Devis.type == TypeDevis.INITIAL,
            Devis.statut == StatutDevis.ACCEPTE,
        )
        .execution_options(populate_existing=True)
    )
    if accord and accord.offre.reparateur_id != visite.reparateur_id:
        return accord.repondu_le
    return None


def cout_visite(db: Session, demande_id: uuid.UUID, reparateur_id: uuid.UUID) -> int:
    """Ce que la visite déjà faite coûte en plus si les travaux vont à ce réparateur."""
    visite = visite_faite(db, demande_id)
    return visite.part_reparateur if visite and visite.reparateur_id != reparateur_id else 0


def solde_reparateur(db: Session, demande: Demande, reparateur_id: uuid.UUID) -> SoldeReparateur:
    materiaux = main_oeuvre = indemnites = 0
    validee = ouverts = en_mission = False
    for intervention in interventions_de(db, demande.id):
        if intervention.reparateur_id != reparateur_id:
            continue
        if intervention.annulee_le:
            indemnites += intervention.indemnite
            continue
        main_oeuvre, materiaux = cout_de_la_mission(db, intervention)
        en_mission = True
        validee = intervention.validee_le is not None
        ouverts = demande.statut in MATERIAUX_AVANCABLES

    def verse(objet: Objet) -> int:
        return _somme(
            db,
            Paiement.montant,
            *_paiements_confirmes(
                demande.id, Paiement.reparateur_id == reparateur_id, Paiement.objet == objet
            ),
        )

    retenu = _somme(
        db,
        Imputation.montant,
        Imputation.demande_id == demande.id,
        Imputation.reparateur_id == reparateur_id,
        Imputation.annulee_le.is_(None),
    )
    main_oeuvre_payee = verse(Objet.MAIN_OEUVRE)
    visite = 0
    diagnostic = visite_faite(db, demande.id)
    if diagnostic and diagnostic.reparateur_id == reparateur_id:
        if visite_exigible_depuis(db, demande, diagnostic):
            visite = diagnostic.part_reparateur
        elif not en_mission:
            # Payée quand elle était due, puis le devis relancé : rien à récupérer.
            visite = min(diagnostic.part_reparateur, main_oeuvre_payee)
    return SoldeReparateur(
        reparateur_id=reparateur_id,
        visite=visite,
        materiaux=materiaux,
        main_oeuvre=main_oeuvre,
        indemnites=indemnites,
        materiaux_payes=verse(Objet.MATERIAUX),
        main_oeuvre_payee=main_oeuvre_payee,
        retenu=retenu,
        validee=validee,
        materiaux_ouverts=ouverts,
    )


def solde_des_retenues(db: Session, reparateur_id: uuid.UUID) -> int:
    """Retenues décidées et pas encore prélevées."""
    decidees = _somme(
        db,
        Retenue.montant,
        Retenue.reparateur_id == reparateur_id,
        Retenue.annulee_le.is_(None),
    )
    prelevees = _somme(
        db,
        Imputation.montant,
        Imputation.reparateur_id == reparateur_id,
        Imputation.annulee_le.is_(None),
    )
    return decidees - prelevees


def frais_de_paiement(db: Session, demande_id: uuid.UUID) -> int:
    return _somme(db, Paiement.frais, *_paiements_confirmes(demande_id))
