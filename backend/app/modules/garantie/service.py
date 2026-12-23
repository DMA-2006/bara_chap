"""Retours sous garantie (RG13) : signalement, planification et issue.

Le retour est gratuit et ne change pas le statut de la demande. S'il n'est pas honoré,
un administrateur peut décider d'une retenue sur les paiements du réparateur.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.models import Demande, Statut
from app.modules.garantie.models import RETOURS_OUVERTS, RetourGarantie, StatutRetour
from app.modules.garantie.schemas import Cloture, Planification
from app.modules.interventions import effets as missions
from app.modules.interventions.models import Intervention

SOUS_GARANTIE = (Statut.VALIDEE, Statut.FACTUREE, Statut.CLOTUREE)
# D'où chaque issue peut être constatée : on ne « réalise » qu'un retour planifié.
ISSUES_POSSIBLES = {
    StatutRetour.REALISE: (StatutRetour.PLANIFIE,),
    StatutRetour.NON_HONORE: RETOURS_OUVERTS,
    StatutRetour.REFUSE: RETOURS_OUVERTS,
}


def _mission_garantie(db: Session, demande: Demande) -> Intervention:
    mission = missions.active(db, demande.id)
    if demande.statut not in SOUS_GARANTIE or mission is None:
        raise ErreurMetier(409, "hors_garantie", "La garantie commence à la validation du travail")
    if mission.fin_garantie_le <= maintenant():
        raise ErreurMetier(409, "garantie_expiree", "La garantie de ce travail est terminée")
    return mission


def signaler(
    db: Session, demande_id: uuid.UUID, auteur: Utilisateur, description: str
) -> tuple[RetourGarantie, bool]:
    """Un seul retour ouvert à la fois. Renvoie (retour, créé)."""
    demandes.demande_accessible(db, demande_id, auteur)
    demande = etats.verrouiller_demande(db, demande_id)
    ouvert = db.scalar(
        select(RetourGarantie)
        .where(
            RetourGarantie.demande_id == demande_id,
            RetourGarantie.statut.in_(RETOURS_OUVERTS),
        )
        .execution_options(populate_existing=True)
    )
    if ouvert:
        if ouvert.description == description:  # renvoi après une coupure
            return ouvert, False
        raise ErreurMetier(409, "retour_deja_ouvert", "Un retour est déjà en cours sur ce dossier")
    mission = _mission_garantie(db, demande)
    retour = RetourGarantie(
        demande_id=demande_id,
        intervention_id=mission.id,
        description=description,
        signale_par=auteur.id,
    )
    db.add(retour)
    db.commit()
    return retour, True


def lister(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> list[RetourGarantie]:
    demandes.demande_accessible(db, demande_id, utilisateur)
    requete = select(RetourGarantie).where(RetourGarantie.demande_id == demande_id)
    return list(db.scalars(requete.order_by(RetourGarantie.signale_le, RetourGarantie.id)))


def _retour_verrouille(db: Session, demande_id: uuid.UUID, retour_id: uuid.UUID) -> RetourGarantie:
    etats.verrouiller_demande(db, demande_id)
    retour = db.scalar(
        select(RetourGarantie)
        .where(RetourGarantie.id == retour_id, RetourGarantie.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if retour is None:
        raise ErreurMetier(404, "retour_introuvable", "Retour introuvable")
    return retour


def _retour_clos() -> ErreurMetier:
    return ErreurMetier(409, "retour_clos", "Ce retour ne peut plus changer ainsi")


def planifier(
    db: Session,
    demande_id: uuid.UUID,
    retour_id: uuid.UUID,
    saisie: Planification,
    auteur: Utilisateur,
) -> RetourGarantie:
    """Fixe le créneau : le réparateur retrouve l'adresse le temps de ce retour."""
    retour = _retour_verrouille(db, demande_id, retour_id)
    if retour.statut not in RETOURS_OUVERTS:
        raise _retour_clos()
    if saisie.creneau_fin <= maintenant():
        raise ErreurMetier(422, "creneau_passe", "Ce créneau est déjà passé")
    mission = db.get_one(Intervention, retour.intervention_id)
    if not mission.reparateur.en_regle:
        raise ErreurMetier(409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif")
    retour.statut = StatutRetour.PLANIFIE
    retour.consigne = saisie.consigne
    retour.creneau_debut = saisie.creneau_debut
    retour.creneau_fin = saisie.creneau_fin
    retour.planifie_par = auteur.id
    db.commit()
    return retour


def cloturer(
    db: Session,
    demande_id: uuid.UUID,
    retour_id: uuid.UUID,
    cloture: Cloture,
    auteur: Utilisateur,
) -> RetourGarantie:
    retour = _retour_verrouille(db, demande_id, retour_id)
    if retour.statut == cloture.resultat:  # renvoi après une coupure
        return retour
    if retour.statut not in ISSUES_POSSIBLES[cloture.resultat]:
        raise _retour_clos()
    retour.statut = cloture.resultat
    retour.cloture_par = auteur.id
    retour.cloture_le = maintenant()
    retour.cloture_motif = cloture.motif
    db.commit()
    return retour
