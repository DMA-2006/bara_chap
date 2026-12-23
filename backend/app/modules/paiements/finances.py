"""Synthèses : l'argent d'un dossier, ce qui reste à payer, l'encours d'un client."""

import uuid
from datetime import timedelta

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur
from app.modules.comptes.service import trouver_entreprise
from app.modules.demandes.models import Demande, Statut
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.diagnostics.models import Diagnostic, StatutDiagnostic
from app.modules.factures import effets as factures
from app.modules.interventions.models import Intervention
from app.modules.offres.models import Offre
from app.modules.paiements import soldes
from app.modules.paiements.models import Imputation, Paiement, Retenue, StatutPaiement
from app.modules.paiements.schemas import (
    AMeVerser,
    APayer,
    Encours,
    Finances,
    MaRetenue,
    MesPaiements,
    MonPaiement,
    SoldeClientLu,
    SoldeReparateurLu,
)
from app.modules.parametres import service as parametres
from app.modules.reparateurs.models import Reparateur


def _demande(db: Session, demande_id: uuid.UUID) -> Demande:
    demande = db.get(Demande, demande_id)
    if demande is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    return demande


def du_dossier(db: Session, demande_id: uuid.UUID) -> Finances:
    demande = _demande(db, demande_id)
    client = soldes.solde_client(db, demande)
    reparateurs = []
    concernes = [i.reparateur_id for i in soldes.interventions_de(db, demande_id)]
    visite = soldes.visite_faite(db, demande_id)
    if visite:
        concernes.append(visite.reparateur_id)
    for reparateur_id in dict.fromkeys(concernes):
        solde = soldes.solde_reparateur(db, demande, reparateur_id)
        fiche = db.get_one(Reparateur, reparateur_id)
        champs = {
            nom: getattr(solde, nom)
            for nom in SoldeReparateurLu.model_fields
            if nom not in ("reparateur_nom", "numero_paiement", "moyen_paiement")
        }
        reparateurs.append(
            SoldeReparateurLu(
                reparateur_nom=fiche.nom,
                numero_paiement=fiche.numero_paiement,
                moyen_paiement=fiche.moyen_paiement,
                **champs,
            )
        )
    frais = soldes.frais_de_paiement(db, demande_id)
    return Finances(
        client=SoldeClientLu(
            du=client.du,
            encaisse=client.encaisse,
            rembourse=client.rembourse,
            reste=client.reste,
            trop_percu=client.trop_percu,
        ),
        reparateurs=reparateurs,
        frais_de_paiement=frais,
        # Prix convenu moins ce qui revient aux réparateurs et les frais réels.
        marge=client.du - sum(r.du for r in reparateurs) - frais,
    )


def _dossiers_non_soldes(
    db: Session, reparateur_id: uuid.UUID | None = None
) -> list[tuple[uuid.UUID, uuid.UUID]]:
    """Les couples (demande, réparateur) sur lesquels quelque chose peut rester dû.

    Cinq requêtes groupées, pour ne détailler ensuite que les dossiers ouverts.
    """

    def filtrer(requete, colonne):
        return requete if reparateur_id is None else requete.where(colonne == reparateur_id)

    def groupes(requete) -> dict:
        return {(demande, rep): montant for demande, rep, montant in db.execute(requete)}

    cout = case(
        (
            Intervention.annulee_le.is_(None),
            Intervention.cout_main_oeuvre + Intervention.cout_materiaux,
        ),
        else_=Intervention.indemnite,
    )
    prevu = groupes(
        filtrer(
            select(Intervention.demande_id, Intervention.reparateur_id, func.sum(cout)),
            Intervention.reparateur_id,
        ).group_by(Intervention.demande_id, Intervention.reparateur_id)
    )
    complements = groupes(
        filtrer(
            select(
                Devis.demande_id,
                Offre.reparateur_id,
                func.sum(Devis.cout_main_oeuvre + Devis.cout_materiaux),
            ).join(Offre, Offre.id == Devis.offre_id),
            Offre.reparateur_id,
        )
        .where(Devis.type == TypeDevis.COMPLEMENTAIRE, Devis.statut == StatutDevis.ACCEPTE)
        .group_by(Devis.demande_id, Offre.reparateur_id)
    )
    verses = groupes(
        filtrer(
            select(Paiement.demande_id, Paiement.reparateur_id, func.sum(Paiement.montant)),
            Paiement.reparateur_id,
        )
        .where(Paiement.statut == StatutPaiement.CONFIRME, Paiement.reparateur_id.is_not(None))
        .group_by(Paiement.demande_id, Paiement.reparateur_id)
    )
    retenus = groupes(
        filtrer(
            select(Imputation.demande_id, Imputation.reparateur_id, func.sum(Imputation.montant)),
            Imputation.reparateur_id,
        )
        .where(Imputation.annulee_le.is_(None))
        .group_by(Imputation.demande_id, Imputation.reparateur_id)
    )
    # Une visite compte à part, sauf si son auteur a les travaux.
    a_les_travaux = (
        select(Intervention.id)
        .where(
            Intervention.demande_id == Diagnostic.demande_id,
            Intervention.reparateur_id == Diagnostic.reparateur_id,
            Intervention.annulee_le.is_(None),
        )
        .exists()
    )
    visites = groupes(
        filtrer(
            select(Diagnostic.demande_id, Diagnostic.reparateur_id, Diagnostic.part_reparateur),
            Diagnostic.reparateur_id,
        ).where(Diagnostic.statut == StatutDiagnostic.REALISE, ~a_les_travaux)
    )
    for cle, montant in visites.items():
        prevu[cle] = prevu.get(cle, 0) + montant
    return [
        cle
        for cle, montant in prevu.items()
        if verses.get(cle, 0) + retenus.get(cle, 0) < montant + complements.get(cle, 0)
    ]


def a_payer(db: Session) -> list[APayer]:
    """RG10 : ce qui est dû aux réparateurs maintenant, le plus ancien d'abord."""
    delai = timedelta(hours=parametres.lire(db, parametres.Cle.DELAI_PAIEMENT_REPARATEUR_HEURES))
    lignes = []
    for demande_id, reparateur_id in _dossiers_non_soldes(db):
        demande = db.get_one(Demande, demande_id)
        if demande.statut == Statut.EN_LITIGE:
            continue
        solde = soldes.solde_reparateur(db, demande, reparateur_id)
        montant = solde.main_oeuvre_exigible
        if solde.validee:
            montant = min(montant + solde.materiaux_exigibles, solde.reste)
        if montant == 0:
            continue
        instants = [
            instant
            for i in soldes.interventions_de(db, demande_id)
            if i.reparateur_id == reparateur_id
            for instant in (i.validee_le, i.annulee_le)
        ]
        if solde.visite:
            visite = soldes.visite_faite(db, demande_id)
            instants.append(soldes.visite_exigible_depuis(db, demande, visite))
        depuis = max(instant for instant in instants if instant is not None)
        fiche = db.get_one(Reparateur, reparateur_id)
        lignes.append(
            APayer(
                demande_id=demande_id,
                reference=demande.reference,
                reparateur_id=reparateur_id,
                reparateur_nom=fiche.nom,
                numero_paiement=fiche.numero_paiement,
                moyen_paiement=fiche.moyen_paiement,
                montant=montant,
                exigible_depuis=depuis,
                a_payer_avant=depuis + delai,
                en_retard=depuis + delai < maintenant(),
            )
        )
    return sorted(lignes, key=lambda ligne: (ligne.exigible_depuis, ligne.reference))


def encours_dune_entreprise(db: Session, entreprise_id: uuid.UUID) -> Encours:
    entreprise = trouver_entreprise(db, entreprise_id)
    return Encours(
        entreprise_id=entreprise.id,
        encours=soldes.encours(db, entreprise.id),
        plafond_encours=entreprise.plafond_encours,
        nouvelles_demandes_bloquees=factures.impaye_bloquant(db, entreprise.id),
    )


def mes_paiements(db: Session, reparateur: Utilisateur, limite: int, decalage: int) -> MesPaiements:
    """Ce que le réparateur a reçu et attend encore. Suspendu ou non : c'est son argent."""
    a_recevoir = []
    for demande_id, reparateur_id in _dossiers_non_soldes(db, reparateur.id):
        demande = db.get_one(Demande, demande_id)
        solde = soldes.solde_reparateur(db, demande, reparateur_id)
        if solde.reste:
            a_recevoir.append(
                AMeVerser(
                    demande_id=demande_id,
                    reference=demande.reference,
                    du=solde.du,
                    paye=solde.paye,
                    retenu=solde.retenu,
                    reste=solde.reste,
                )
            )
    # Chaque champ est choisi ici : rien d'autre ne sort vers le réparateur.
    recus = db.execute(
        select(Paiement, Demande.reference)
        .join(Demande, Demande.id == Paiement.demande_id)
        .where(
            Paiement.reparateur_id == reparateur.id,
            Paiement.statut == StatutPaiement.CONFIRME,
        )
        .order_by(Paiement.cree_le.desc(), Paiement.id)
        .limit(limite)
        .offset(decalage)
    )
    retenues = db.execute(
        select(Retenue, Demande.reference)
        .join(Demande, Demande.id == Retenue.demande_id)
        .where(Retenue.reparateur_id == reparateur.id, Retenue.annulee_le.is_(None))
        .order_by(Retenue.cree_le.desc(), Retenue.id)
    )
    return MesPaiements(
        a_recevoir=sorted(a_recevoir, key=lambda ligne: ligne.reference),
        paiements=[
            MonPaiement(
                id=paiement.id,
                demande_id=paiement.demande_id,
                reference=reference,
                objet=paiement.objet,
                montant=paiement.montant,
                moyen=paiement.moyen,
                reference_externe=paiement.reference_externe,
                cree_le=paiement.cree_le,
            )
            for paiement, reference in recus
        ],
        retenues=[
            MaRetenue(
                reference=reference,
                montant=retenue.montant,
                motif=retenue.motif,
                cree_le=retenue.cree_le,
            )
            for retenue, reference in retenues
        ],
        solde_retenues=soldes.solde_des_retenues(db, reparateur.id),
    )
