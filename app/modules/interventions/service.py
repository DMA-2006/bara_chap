"""Affectation, travaux, preuves et validation (T07 à T10, T13, RG6, RG8, RG9).

Comme pour les devis, chaque action se fait sous le verrou de la demande.
"""

import uuid
from datetime import datetime, timedelta

from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import preparer_envoi
from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.core.stockage import Stockage
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis import effets, marge
from app.modules.devis import service as devis
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.echanges import service as echanges
from app.modules.echanges.models import Phase, PieceJointe
from app.modules.interventions.effets import active, retirer
from app.modules.interventions.models import Intervention, ModeValidation
from app.modules.interventions.schemas import (
    Affectation,
    ComplementSaisie,
    Creneau,
    ReponseComplement,
)
from app.modules.notifications import service as notifications
from app.modules.notifications.models import Evenement
from app.modules.offres import service as offres
from app.modules.offres.models import Offre, StatutOffre, TypeOffre
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres
from app.modules.reparateurs.models import Reparateur

MOTIF_VALIDATION_AUTO = "Sans réponse du client"
# Les statuts de la demande pendant lesquels chaque photo s'envoie.
STATUTS_DE_LA_PHASE = {
    Phase.AVANT: (Statut.AFFECTEE,),
    Phase.APRES: (Statut.EN_COURS,),
    # Le reçu des matériaux, pour en obtenir l'avance puis le remboursement (RG10).
    Phase.JUSTIFICATIF: soldes.MATERIAUX_AVANCABLES,
}
ACTEURS_DE_VALIDATION = {
    ModeValidation.CLIENT: Acteur.CLIENT,
    ModeValidation.AUTO: Acteur.SYSTEME,
    ModeValidation.ARBITRAGE: Acteur.ADMIN,
}


def _introuvable() -> ErreurMetier:
    return ErreurMetier(404, "intervention_introuvable", "Intervention introuvable")


def _mauvais_moment(message: str) -> ErreurMetier:
    return ErreurMetier(409, "transition_interdite", message)


# Affectation


def _verifier_creneau(creneau: Creneau) -> None:
    if creneau.creneau_fin <= maintenant():
        raise ErreurMetier(422, "creneau_passe", "Ce créneau est déjà passé")


def _offre_a_affecter(db: Session, demande_id: uuid.UUID, offre_id: uuid.UUID | None) -> Offre:
    retenue = offres.initiale_retenue(db, demande_id)
    if retenue:
        if offre_id not in (None, retenue.id):
            raise ErreurMetier(
                409, "offre_retenue", "Une autre offre est retenue : l'écarter d'abord"
            )
        return retenue
    if offre_id is None:
        raise ErreurMetier(409, "offre_a_choisir", "Choisir l'offre du nouveau réparateur")
    offre = offres.trouver(db, demande_id, offre_id)
    if offre.type != TypeOffre.INITIAL or offre.statut != StatutOffre.PROPOSEE:
        raise ErreurMetier(409, "offre_non_disponible", "Cette offre n'a pas de prix disponible")
    return offre


def affecter(
    db: Session, demande_id: uuid.UUID, donnees: Affectation, auteur: Utilisateur
) -> Intervention:
    """T07 : un réparateur en règle, un acompte versé, un lieu et un créneau."""
    demande = etats.verrouiller_demande(db, demande_id)
    # La sortie de litige mène aussi à AFFECTEE, par une autre action (T15).
    if demande.statut != Statut.ACCEPTEE:
        raise _mauvais_moment("Seule une demande acceptée s'affecte")
    _exiger_lacompte(db, demande)
    offre = _offre_a_affecter(db, demande_id, donnees.offre_id)
    reparateur = offre.reparateur
    if not reparateur.en_regle:
        raise ErreurMetier(409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif")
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
    _verifier_creneau(donnees)

    derogation = None
    if offre.statut != StatutOffre.RETENUE:  # remplacement : le prix client ne change pas
        cout = offre.cout_total + soldes.cout_visite(db, demande_id, reparateur.utilisateur_id)
        minimum = marge.prix_minimum(cout, marge.charger(db))
        if soldes.total_des_devis(db, demande_id) < minimum:
            devis.verifier_derogation(auteur, donnees.derogation_motif, minimum)
            derogation = donnees.derogation_motif
        offre.statut = StatutOffre.RETENUE
    effets.ecarter_les_offres(db, demande_id, sauf=offre.id)

    intervention = Intervention(
        demande=demande,
        reparateur=reparateur,
        offre=offre,
        cout_main_oeuvre=offre.prix_main_oeuvre,
        cout_materiaux=offre.prix_materiaux,
        creneau_debut=donnees.creneau_debut,
        creneau_fin=donnees.creneau_fin,
        affectee_par=auteur.id,
        derogation_motif=derogation,
        derogation_par=auteur.id if derogation else None,
    )
    db.add(intervention)
    etats.changer_statut(db, demande_id, Statut.AFFECTEE, etats.acteur_de(auteur.role), auteur.id)
    notifications.prevoir(db, demande_id, Evenement.MISSION_AFFECTEE)
    db.commit()
    return intervention


def _exiger_lacompte(db: Session, demande: Demande) -> None:
    """RG6 : un acompte annulé après coup doit être saisi à nouveau avant d'affecter."""
    accord = db.scalars(
        select(Devis).where(
            Devis.demande_id == demande.id,
            Devis.type == TypeDevis.INITIAL,
            Devis.statut == StatutDevis.ACCEPTE,
        )
    ).one()
    if soldes.solde_client(db, demande).net < accord.acompte:
        raise ErreurMetier(
            409, "acompte_incomplet", f"L'acompte de {accord.acompte} F n'est pas encaissé"
        )


def changer_creneau(db: Session, demande_id: uuid.UUID, creneau: Creneau) -> Intervention:
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut != Statut.AFFECTEE:
        raise _mauvais_moment("Le créneau se change avant le début des travaux")
    _verifier_creneau(creneau)
    intervention = active(db, demande_id)
    intervention.creneau_debut = creneau.creneau_debut
    intervention.creneau_fin = creneau.creneau_fin
    db.commit()
    return intervention


def desaffecter(
    db: Session, demande_id: uuid.UUID, motif: str, auteur: Utilisateur
) -> Intervention:
    """T13 : désistement ou absence. Le réparateur perd l'accès au dossier."""
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut != Statut.AFFECTEE:
        raise _mauvais_moment("Seul un réparateur affecté, avant les travaux, se remplace")
    intervention = active(db, demande_id)
    retirer(db, intervention, motif)
    etats.changer_statut(
        db, demande_id, Statut.ACCEPTEE, etats.acteur_de(auteur.role), auteur.id, motif
    )
    db.commit()
    return intervention


# Lectures


def lister(db: Session, demande_id: uuid.UUID) -> list[Intervention]:
    if db.get(Demande, demande_id) is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    return list(
        db.scalars(
            select(Intervention)
            .where(Intervention.demande_id == demande_id)
            .order_by(Intervention.affectee_le, Intervention.id)
        )
    )


def courante(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> Intervention:
    demandes.demande_accessible(db, demande_id, utilisateur)
    intervention = active(db, demande_id)
    if intervention is None:
        raise _introuvable()
    return intervention


def mes_interventions(
    db: Session, reparateur: Utilisateur, limite: int, decalage: int
) -> list[Intervention]:
    fiche = db.get(Reparateur, reparateur.id)
    if fiche is None or not fiche.en_regle:
        return []
    return list(
        db.scalars(
            select(Intervention)
            .where(Intervention.reparateur_id == reparateur.id)
            .order_by(Intervention.affectee_le.desc(), Intervention.id)
            .limit(limite)
            .offset(decalage)
        )
    )


def mon_intervention(
    db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID
) -> Intervention:
    """Celle d'un autre réparateur est « introuvable »."""
    intervention = db.get(Intervention, intervention_id)
    if (
        intervention is None
        or intervention.reparateur_id != reparateur.id
        or not intervention.reparateur.en_regle
    ):
        raise _introuvable()
    return intervention


def preuves(db: Session, intervention_id: uuid.UUID, phase: Phase) -> list[PieceJointe]:
    return list(
        db.scalars(
            select(PieceJointe)
            .where(PieceJointe.intervention_id == intervention_id, PieceJointe.phase == phase)
            .order_by(PieceJointe.cree_le, PieceJointe.id)
        )
    )


def _nombre_de_preuves(db: Session, intervention: Intervention, phase: Phase) -> int:
    requete = (
        select(func.count())
        .select_from(PieceJointe)
        .where(PieceJointe.intervention_id == intervention.id, PieceJointe.phase == phase)
    )
    # Après un litige, le travail repris se prouve par de nouvelles photos « après ».
    if phase == Phase.APRES and intervention.reprise_le:
        requete = requete.where(PieceJointe.cree_le >= intervention.reprise_le)
    return db.scalar(requete)


def complements(db: Session, intervention: Intervention) -> list[tuple[Offre, ReponseComplement]]:
    """Les compléments demandés pendant cette intervention, et où ils en sont."""
    lignes = db.scalars(
        select(Offre)
        .where(
            Offre.demande_id == intervention.demande_id,
            Offre.reparateur_id == intervention.reparateur_id,
            Offre.type == TypeOffre.COMPLEMENTAIRE,
            Offre.sollicitee_le >= intervention.affectee_le,
        )
        .order_by(Offre.sollicitee_le, Offre.id)
    )
    return [(offre, _reponse_au_complement(db, offre)) for offre in lignes]


def _reponse_au_complement(db: Session, offre: Offre) -> ReponseComplement:
    if offre.statut == StatutOffre.PROPOSEE:
        return ReponseComplement.EN_ATTENTE
    if offre.statut == StatutOffre.RETENUE:
        envois = db.scalars(select(Devis).where(Devis.offre_id == offre.id)).all()
        if any(d.statut == StatutDevis.ACCEPTE for d in envois):
            return ReponseComplement.ACCEPTE
        if any(d.statut == StatutDevis.ENVOYE and not d.echu for d in envois):
            return ReponseComplement.EN_ATTENTE
    return ReponseComplement.REFUSE


# Actions du réparateur


def verrouiller_mon_intervention(
    db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID
) -> Intervention:
    intervention = mon_intervention(db, reparateur, intervention_id)
    etats.verrouiller_demande(db, intervention.demande_id)
    db.refresh(intervention)  # relue après le verrou
    return intervention


def exiger_mission_en_main(intervention: Intervention) -> None:
    if intervention.annulee_le:
        raise ErreurMetier(409, "intervention_annulee", "Cette mission vous a été retirée")


def _exiger(intervention: Intervention, *statuts: Statut) -> None:
    exiger_mission_en_main(intervention)
    if intervention.demande.statut not in statuts:
        attendus = ", ".join(statut.value for statut in statuts)
        raise _mauvais_moment(f"Action possible seulement au statut {attendus}")


def _preuve_deja_recue(
    db: Session,
    intervention_id: uuid.UUID,
    auteur_id: uuid.UUID,
    cle_envoi: uuid.UUID,
    phase: Phase,
) -> PieceJointe | None:
    piece = db.scalar(
        select(PieceJointe).where(
            PieceJointe.auteur_id == auteur_id, PieceJointe.cle_envoi == cle_envoi
        )
    )
    if piece and (piece.intervention_id, piece.phase) != (intervention_id, phase):
        raise ErreurMetier(409, "cle_envoi_reutilisee", "Cette clé d'envoi a déjà servi ailleurs")
    return piece


def _verifier_ajout(db: Session, intervention: Intervention, phase: Phase) -> None:
    _exiger(intervention, *STATUTS_DE_LA_PHASE[phase])
    if _nombre_de_preuves(db, intervention, phase) >= get_settings().max_fichiers_par_demande:
        raise ErreurMetier(409, "trop_de_fichiers", "Nombre maximal de photos atteint")


def ajouter_preuve(
    db: Session,
    stockage: Stockage,
    reparateur: Utilisateur,
    intervention_id: uuid.UUID,
    phase: Phase,
    cle_envoi: uuid.UUID,
    envoi: UploadFile,
) -> tuple[PieceJointe, bool]:
    """RG8 : photos « avant » puis « après », datées par le serveur. Et les reçus (RG10)."""
    intervention = mon_intervention(db, reparateur, intervention_id)
    existante = _preuve_deja_recue(db, intervention_id, reparateur.id, cle_envoi, phase)
    if existante:
        return existante, False
    _verifier_ajout(db, intervention, phase)
    pret = preparer_envoi(envoi)  # hors verrou : le traitement d'image est lent
    if pret.type != "photo":
        raise ErreurMetier(422, "photo_attendue", "Une preuve est une photo")

    intervention = verrouiller_mon_intervention(db, reparateur, intervention_id)
    existante = _preuve_deja_recue(db, intervention_id, reparateur.id, cle_envoi, phase)
    if existante:
        return existante, False
    _verifier_ajout(db, intervention, phase)
    piece = echanges.nouvelle_piece(
        intervention.demande_id,
        reparateur.id,
        cle_envoi,
        pret,
        phase=phase,
        intervention_id=intervention.id,
    )
    echanges.enregistrer_avec_fichier(db, stockage, piece, pret)
    return piece, True


def exiger_photos(db: Session, intervention: Intervention, phase: Phase) -> None:
    minimum = parametres.lire(db, parametres.Cle.PREUVES_PHOTOS_MIN)
    if _nombre_de_preuves(db, intervention, phase) < minimum:
        moment = "avant" if phase == Phase.AVANT else "après"
        raise ErreurMetier(
            409, "photos_insuffisantes", f"Il faut au moins {minimum} photos « {moment} »"
        )


def demarrer(db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID) -> Intervention:
    """T08."""
    intervention = verrouiller_mon_intervention(db, reparateur, intervention_id)
    if intervention.debut_le and not intervention.annulee_le:  # renvoi après une coupure
        return intervention
    _exiger(intervention, Statut.AFFECTEE)
    exiger_photos(db, intervention, Phase.AVANT)
    intervention.debut_le = maintenant()
    etats.changer_statut(
        db, intervention.demande_id, Statut.EN_COURS, Acteur.REPARATEUR, reparateur.id
    )
    db.commit()
    return intervention


def _complement_en_attente(db: Session, demande_id: uuid.UUID) -> bool:
    """Signalé et pas encore chiffré, ou envoyé au client sans réponse."""
    offre = db.scalar(
        select(Offre.id).where(
            Offre.demande_id == demande_id,
            Offre.type == TypeOffre.COMPLEMENTAIRE,
            Offre.statut == StatutOffre.PROPOSEE,
        )
    )
    return offre is not None or devis.devis_en_attente(db, demande_id) is not None


def terminer(db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID) -> Intervention:
    """T09 : photos « après », et aucun devis complémentaire en attente (RG5)."""
    intervention = verrouiller_mon_intervention(db, reparateur, intervention_id)
    if intervention.fin_le and not intervention.annulee_le:
        return intervention
    devis.expirer_si_echu(db, intervention.demande_id)
    _exiger(intervention, Statut.EN_COURS)
    exiger_photos(db, intervention, Phase.APRES)
    if _complement_en_attente(db, intervention.demande_id):
        raise ErreurMetier(
            409, "complement_en_attente", "Un travail en plus attend encore une réponse"
        )
    intervention.fin_le = maintenant()
    etats.changer_statut(
        db, intervention.demande_id, Statut.PREUVES_ENVOYEES, Acteur.REPARATEUR, reparateur.id
    )
    notifications.prevoir(db, intervention.demande_id, Evenement.PREUVES_ENVOYEES)
    db.commit()
    return intervention


def demander_complement(
    db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID, saisie: ComplementSaisie
) -> tuple[Offre, bool]:
    """RG5 : le travail diffère de ce qui était prévu. Renvoie (complément, créé)."""
    intervention = verrouiller_mon_intervention(db, reparateur, intervention_id)
    _exiger(intervention, Statut.EN_COURS)
    devis.expirer_si_echu(db, intervention.demande_id)
    champs = saisie.model_dump()
    for offre, reponse in complements(db, intervention):
        identique = all(getattr(offre, champ) == valeur for champ, valeur in champs.items())
        if identique and reponse != ReponseComplement.REFUSE:  # renvoi après une coupure
            return offre, False
    if _complement_en_attente(db, intervention.demande_id):
        raise ErreurMetier(
            409, "complement_en_attente", "Un travail en plus attend déjà une réponse"
        )
    instant = maintenant()
    offre = Offre(
        demande=intervention.demande,
        reparateur=intervention.reparateur,
        type=TypeOffre.COMPLEMENTAIRE,
        statut=StatutOffre.PROPOSEE,
        sollicitee_par=reparateur.id,
        sollicitee_le=instant,
        repondu_le=instant,
        pieces=[],
        **champs,
    )
    db.add(offre)
    db.flush()
    notifications.prevoir(
        db, intervention.demande_id, Evenement.COMPLEMENT_SIGNALE, offre_id=offre.id
    )
    db.commit()
    return offre, True


# Validation


def valider_la_mission(
    db: Session,
    intervention: Intervention,
    mode: ModeValidation,
    auteur_id: uuid.UUID | None,
    motif: str | None = None,
) -> None:
    """T10 : la garantie démarre (RG13)."""
    instant = maintenant()
    intervention.validee_le = instant
    intervention.mode_validation = mode
    intervention.fin_garantie_le = instant + timedelta(
        days=parametres.lire(db, parametres.Cle.GARANTIE_JOURS)
    )
    etats.changer_statut(
        db,
        intervention.demande_id,
        Statut.VALIDEE,
        ACTEURS_DE_VALIDATION[mode],
        auteur_id,
        motif,
    )


def valider(db: Session, demande_id: uuid.UUID, client: Utilisateur) -> Intervention:
    """Le client confirme qu'il est satisfait."""
    demandes.demande_accessible(db, demande_id, client)
    demande = etats.verrouiller_demande(db, demande_id)
    intervention = active(db, demande_id)
    if intervention and intervention.validee_le:  # renvoi, ou validation automatique
        return intervention
    if demande.statut != Statut.PREUVES_ENVOYEES:
        raise _mauvais_moment("Il n'y a pas de travail à valider")
    valider_la_mission(db, intervention, ModeValidation.CLIENT, client.id)
    db.commit()
    return intervention


def _seuil_de_validation(db: Session) -> datetime:
    """Les travaux terminés avant cet instant sont réputés acceptés."""
    delai = timedelta(hours=parametres.lire(db, parametres.Cle.VALIDATION_AUTO_HEURES))
    return maintenant() - delai


def valider_si_echu(db: Session, demande_id: uuid.UUID) -> bool:
    """RG9. La demande doit être verrouillée. Ne fait pas commit()."""
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut != Statut.PREUVES_ENVOYEES:
        return False
    intervention = active(db, demande_id)
    if intervention.fin_le > _seuil_de_validation(db):
        return False
    valider_la_mission(db, intervention, ModeValidation.AUTO, None, MOTIF_VALIDATION_AUTO)
    return True


def valider_les_interventions_echues(db: Session) -> Bilan:
    """RG9, pour la tâche planifiée : `traites` compte les dossiers validés."""
    echues = db.scalars(
        select(Intervention.demande_id)
        .join(Demande, Demande.id == Intervention.demande_id)
        .where(
            Demande.statut == Statut.PREUVES_ENVOYEES,
            Intervention.annulee_le.is_(None),
            Intervention.fin_le <= _seuil_de_validation(db),
        )
    ).all()
    # Chaque dossier est relu sous son verrou : le client a pu répondre entre-temps.
    return traiter_un_par_un(db, echues, lambda demande_id: valider_si_echu(db, demande_id))
