"""Relances des factures impayées (RG11), par SMS, aux heures ouvrées.

Chaque relance est enregistrée avant l'envoi : deux exécutions simultanées n'envoient
pas deux fois le même message. Un envoi raté est effacé, pour être retenté.
"""

import logging
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.modules.auth.sms import EnvoiSms
from app.modules.comptes.models import MembreEntreprise, Utilisateur
from app.modules.demandes import etats
from app.modules.demandes.models import Demande
from app.modules.factures import effets
from app.modules.factures.models import Facture, RelanceFacture
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres

logger = logging.getLogger(__name__)

# Au-delà, une relance jamais confirmée vient d'une exécution interrompue : on la reprend.
REPRISE = timedelta(minutes=10)


def _destinataire(db: Session, demande: Demande) -> Utilisateur | None:
    """La personne qui a déclaré la panne, sinon un autre compte actif de l'entreprise."""
    membres = db.scalars(
        select(Utilisateur)
        .join(MembreEntreprise, MembreEntreprise.utilisateur_id == Utilisateur.id)
        .where(MembreEntreprise.entreprise_id == demande.entreprise_id, Utilisateur.actif)
        .order_by(Utilisateur.cree_le, Utilisateur.id)
    ).all()
    auteur = next((membre for membre in membres if membre.id == demande.cree_par), None)
    return auteur or next(iter(membres), None)


def rediger(facture: Facture, reste: int, blocage_le: datetime, instant: datetime) -> str:
    """Un seul SMS : 160 caractères de l'alphabet GSM (é et à compris, pas ê ni ç)."""
    montant = f"{reste:,}".replace(",", " ")
    debut = (
        f"BARA'CHAP : il reste {montant} F à régler sur la facture {facture.numero} "
        f"(échéance {facture.echeance_le:%d/%m})."
    )
    if blocage_le > instant:
        return f"{debut} Sans paiement, demandes bloquées le {blocage_le:%d/%m}."
    return f"{debut} Nouvelles demandes bloquées."


def _relancer(
    db: Session,
    demande_id: uuid.UUID,
    sms: Callable[[], EnvoiSms],
    delais: dict[int, int],
    instant: datetime,
) -> bool:
    demande = etats.verrouiller_demande(db, demande_id)
    facture = effets.facture_de(db, demande_id)
    if facture is None or facture.payee_le:
        return False
    # La plus avancée des relances dues : après une panne, on n'en envoie pas deux d'un coup.
    dus = [rang for rang, jours in delais.items() if instant - facture.emise_le >= _jours(jours)]
    if not dus:
        return False
    rang = max(dus)
    relance = db.scalar(
        select(RelanceFacture)
        .where(RelanceFacture.facture_id == facture.id, RelanceFacture.rang >= rang)
        .order_by(RelanceFacture.rang.desc())
        .limit(1)
        .execution_options(populate_existing=True)
    )
    if relance and (relance.envoyee_le or relance.cree_le > instant - REPRISE):
        return False
    reste = soldes.solde_client(db, demande).reste
    destinataire = _destinataire(db, demande)
    if reste == 0 or destinataire is None:
        if reste:
            logger.warning("Facture %s : aucun compte actif à relancer", facture.numero)
        return False

    blocage = _jours(parametres.lire(db, parametres.Cle.BLOCAGE_IMPAYE_JOURS))
    message = rediger(facture, reste, facture.emise_le + blocage, instant)
    envoi = sms()
    if relance is None:
        relance = RelanceFacture(facture_id=facture.id, rang=rang)
        db.add(relance)
    relance.telephone = destinataire.telephone
    relance.message = message
    relance.montant = reste
    relance.cree_le = instant
    db.commit()  # la relance est réservée, et la demande déverrouillée avant l'envoi

    try:
        envoi.envoyer(relance.telephone, relance.message)
    except Exception:
        db.delete(relance)
        db.commit()
        raise
    relance.envoyee_le = instant
    return True


def _jours(nombre: int) -> timedelta:
    return timedelta(days=nombre)


def envoyer_les_relances(
    db: Session, sms: Callable[[], EnvoiSms], instant: datetime | None = None
) -> Bilan:
    """Pour la tâche planifiée : `traites` compte les SMS envoyés.

    `sms` n'est appelé que s'il y a quelque chose à envoyer.
    """
    instant = instant or maintenant()
    if not parametres.horaires(db).ouvert(instant):
        return Bilan()
    delais = {
        1: parametres.lire(db, parametres.Cle.RELANCE_1_JOURS),
        2: parametres.lire(db, parametres.Cle.RELANCE_2_JOURS),
    }
    seuil = instant - _jours(min(delais.values()))
    impayees = db.scalars(
        select(Facture.demande_id)
        .where(Facture.payee_le.is_(None), Facture.emise_le <= seuil)
        .order_by(Facture.emise_le)
    ).all()
    return traiter_un_par_un(
        db, impayees, lambda demande_id: _relancer(db, demande_id, sms, delais, instant)
    )


def lister(
    db: Session, demande_id: uuid.UUID | None, limite: int, decalage: int
) -> list[tuple[RelanceFacture, Facture]]:
    requete = (
        select(RelanceFacture, Facture)
        .join(Facture, Facture.id == RelanceFacture.facture_id)
        .order_by(RelanceFacture.cree_le.desc(), RelanceFacture.id)
    )
    if demande_id:
        requete = requete.where(Facture.demande_id == demande_id)
    return list(db.execute(requete.limit(limite).offset(decalage)).tuples())
