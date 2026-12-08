"""Notifications par e-mail : chacun apprend qu'une action l'attend, sans ouvrir l'application.

- L'action note la notification dans sa propre transaction (prevoir) : une action annulée
  ne prévient personne, une action enregistrée prévient toujours, même après une panne.
- Le message se rédige à l'envoi, d'après l'état du dossier à cet instant. Si le dossier a
  déjà avancé (devis accepté, demande prise en charge…), rien ne part.
- Comme le reste des e-mails : aucun lien. Le cloisonnement (RG7) vaut aussi ici : le client
  ne lit jamais le prix du réparateur, le réparateur ne lit ni le prix client ni l'adresse,
  qu'il trouve dans l'application.
"""

import logging
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.modules.auth.courriel import EnvoiCourriel
from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, Utilisateur
from app.modules.demandes.models import Demande, Statut, Urgence
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.interventions.models import Intervention
from app.modules.notifications.models import Evenement, Issue, Notification
from app.modules.offres.models import Offre, StatutOffre
from app.modules.parametres import service as parametres

logger = logging.getLogger(__name__)

# Clé de Session.info : les notifications notées pendant la requête, à envoyer après la réponse.
A_ENVOYER = "notifications_a_envoyer"
# Au-delà, l'adresse est sans doute fausse ou le serveur refuse : on arrête d'insister.
ECHECS_MAX = 5
# Domaine réservé, jamais livré : les comptes d'avant les adresses e-mail (voir la migration
# a41c7e92b8d3).
_ADRESSE_FACTICE = ".invalid"

_NOMS = {
    "adjame": "Adjamé",
    "attecoube": "Attécoubé",
    "port_bouet": "Port-Bouët",
    "electricite": "Électricité",
}


def prevoir(
    db: Session,
    demande_id: uuid.UUID,
    evenement: Evenement,
    offre_id: uuid.UUID | None = None,
) -> None:
    """À appeler dans la transaction de l'action ; l'appelant fait commit()."""
    notification = Notification(demande_id=demande_id, evenement=evenement, offre_id=offre_id)
    db.add(notification)
    db.info.setdefault(A_ENVOYER, []).append(notification)


@dataclass(frozen=True)
class Message:
    destinataires: list[Utilisateur]
    sujet: str
    texte: str


def _nom(code: str) -> str:
    return _NOMS.get(code, code.replace("_", " ").capitalize())


def _montant(valeur: int) -> str:
    return f"{valeur:,}".replace(",", " ") + " F"


def _date(instant: datetime) -> str:
    # Abidjan vit à l'heure UTC, sans heure d'été.
    return f"{instant.astimezone(UTC):%d/%m à %Hh%M}"


def _client(db: Session, demande: Demande) -> list[Utilisateur]:
    contact = comptes.contact_client(db, demande.entreprise_id, demande.cree_par)
    return [contact] if contact else []


def _personnel(db: Session) -> list[Utilisateur]:
    """Les opérateurs, sinon les administrateurs : quelqu'un doit toujours être prévenu."""
    for role in (Role.OPERATEUR, Role.ADMIN):
        personnel = list(
            db.scalars(
                select(Utilisateur)
                .where(Utilisateur.role == role, Utilisateur.actif)
                .order_by(Utilisateur.cree_le, Utilisateur.id)
            )
        )
        if personnel:
            return personnel
    return []


def _nouvelle_demande(db: Session, demande: Demande, _: Offre | None) -> Message | None:
    if demande.statut != Statut.NOUVELLE:
        return None
    personnel = _personnel(db)
    urgence = "" if demande.urgence == Urgence.NORMALE else f" ({demande.urgence.value.upper()})"
    return Message(
        personnel,
        f"BARA'CHAP : nouvelle demande {demande.reference}{urgence}",
        "Bonjour,\n\n"
        "Une nouvelle demande attend d'être prise en charge.\n\n"
        f"Référence : {demande.reference}\n"
        f"Entreprise : {demande.entreprise_nom}\n"
        f"Métier : {_nom(demande.categorie)}\n"
        f"Commune : {_nom(demande.commune)}\n"
        f"Urgence : {demande.urgence.value}\n\n"
        "Le client attend son devis dans les 30 minutes en heures ouvrées.",
    )


def _devis_envoye(db: Session, demande: Demande, _: Offre | None) -> Message | None:
    devis = db.scalar(
        select(Devis).where(Devis.demande_id == demande.id, Devis.statut == StatutDevis.ENVOYE)
    )
    if devis is None or devis.echu:
        return None
    echeance = f"Il est valable jusqu'au {_date(devis.expire_le)}."
    if devis.type == TypeDevis.COMPLEMENTAIRE:
        return Message(
            _client(db, demande),
            f"BARA'CHAP : travaux en plus à accepter ({demande.reference})",
            "Bonjour,\n\n"
            f"Sur place, le réparateur a trouvé un travail en plus pour la demande "
            f"{demande.reference} : {devis.objet}\n\n"
            f"Prix du travail en plus : {_montant(devis.prix_client)}, ajouté à la facture.\n"
            f"{echeance}\n\n"
            "Les travaux sont en pause en attendant votre réponse. Ouvrez l'application "
            "BARA'CHAP pour accepter ou refuser.",
        )
    return Message(
        _client(db, demande),
        f"BARA'CHAP : votre devis est prêt ({demande.reference})",
        "Bonjour,\n\n"
        f"Votre devis pour la demande {demande.reference} ({_nom(demande.categorie)}) est prêt.\n\n"
        f"Prix : {_montant(devis.prix_client)}, sous réserve du diagnostic sur place.\n"
        f"Acompte à verser à l'accord : {_montant(devis.acompte)}.\n"
        f"{echeance}\n\n"
        "Ouvrez l'application BARA'CHAP pour l'accepter ou le refuser.",
    )


def _mission(db: Session, demande: Demande) -> Intervention | None:
    return db.scalar(
        select(Intervention).where(
            Intervention.demande_id == demande.id, Intervention.annulee_le.is_(None)
        )
    )


def _mission_affectee(db: Session, demande: Demande, _: Offre | None) -> Message | None:
    mission = _mission(db, demande)
    if demande.statut != Statut.AFFECTEE or mission is None:
        return None
    return Message(
        [mission.reparateur.utilisateur],
        f"BARA'CHAP : nouvelle mission {demande.reference}",
        "Bonjour,\n\n"
        "Une mission vous est confiée.\n\n"
        f"Référence : {demande.reference}\n"
        f"Métier : {_nom(demande.categorie)}\n"
        f"Commune : {_nom(demande.commune)}\n"
        f"Créneau : du {_date(mission.creneau_debut)} au {_date(mission.creneau_fin)}\n\n"
        "L'adresse et le contact sur place sont dans l'application BARA'CHAP. Prenez les "
        "photos « avant » en arrivant, avant de commencer.",
    )


def _preuves_envoyees(db: Session, demande: Demande, _: Offre | None) -> Message | None:
    mission = _mission(db, demande)
    if demande.statut != Statut.PREUVES_ENVOYEES or mission is None or mission.fin_le is None:
        return None
    heures = parametres.lire(db, parametres.Cle.VALIDATION_AUTO_HEURES)
    return Message(
        _client(db, demande),
        f"BARA'CHAP : travaux terminés, à valider ({demande.reference})",
        "Bonjour,\n\n"
        f"Le réparateur a terminé les travaux de la demande {demande.reference} et envoyé "
        "ses photos.\n\n"
        "Vérifiez-les dans l'application BARA'CHAP, puis validez le travail ou signalez un "
        "problème.\n\n"
        f"Sans réponse de votre part avant le "
        f"{_date(mission.fin_le + timedelta(hours=heures))}, le travail sera considéré "
        "comme validé.",
    )


def _consultation(db: Session, demande: Demande, offre: Offre | None) -> Message | None:
    # Toujours sans prix répondu, et la consultation toujours ouverte.
    ouverte = demande.statut in (Statut.EN_QUALIFICATION, Statut.ACCEPTEE)
    if offre is None or offre.statut != StatutOffre.SOLLICITEE or not ouverte:
        return None
    # Ni le client, ni l'adresse, ni la description : tout est dans l'application.
    return Message(
        [offre.reparateur.utilisateur],
        f"BARA'CHAP : votre prix est demandé ({demande.reference})",
        "Bonjour,\n\n"
        "BARA'CHAP vous consulte pour un travail.\n\n"
        f"Référence : {demande.reference}\n"
        f"Métier : {_nom(demande.categorie)}\n"
        f"Commune : {_nom(demande.commune)}\n"
        f"Urgence : {demande.urgence.value}\n\n"
        "Ouvrez l'application BARA'CHAP pour voir la panne et donner votre prix, ou "
        "renoncer. Plus vous répondez vite, plus vous avez de chances d'être retenu.",
    )


def _complement_signale(db: Session, demande: Demande, offre: Offre | None) -> Message | None:
    en_attente = offre is not None and offre.statut == StatutOffre.PROPOSEE
    if not en_attente or demande.statut != Statut.EN_COURS:
        return None  # déjà chiffré pour le client, refusé, ou travaux arrêtés
    # L'opérateur du dossier, sinon tout le personnel.
    responsable = db.get(Utilisateur, demande.operateur_id) if demande.operateur_id else None
    destinataires = [responsable] if responsable and responsable.actif else _personnel(db)
    return Message(
        destinataires,
        f"BARA'CHAP : travail en plus à chiffrer ({demande.reference})",
        "Bonjour,\n\n"
        f"Sur la demande {demande.reference}, le réparateur {offre.reparateur_nom} a trouvé "
        "un travail en plus. Les travaux sont en pause.\n\n"
        f"Constat : {offre.description}\n"
        f"Main-d'œuvre : {_montant(offre.prix_main_oeuvre)}\n"
        f"Matériaux : {_montant(offre.prix_materiaux)}\n\n"
        "Envoyez le devis complémentaire au client, ou refusez le travail en plus.",
    )


REDACTION: dict[Evenement, Callable[[Session, Demande, Offre | None], Message | None]] = {
    Evenement.NOUVELLE_DEMANDE: _nouvelle_demande,
    Evenement.DEVIS_ENVOYE: _devis_envoye,
    Evenement.MISSION_AFFECTEE: _mission_affectee,
    Evenement.PREUVES_ENVOYEES: _preuves_envoyees,
    Evenement.CONSULTATION: _consultation,
    Evenement.COMPLEMENT_SIGNALE: _complement_signale,
}


def _clore(notification: Notification, issue: Issue, instant: datetime) -> None:
    notification.issue = issue
    notification.traitee_le = instant


def _joignable(utilisateur: Utilisateur) -> bool:
    return utilisateur.actif and not utilisateur.email.endswith(_ADRESSE_FACTICE)


def traiter(
    db: Session,
    notification_id: int,
    courriel: Callable[[], EnvoiCourriel],
    instant: datetime | None = None,
) -> int:
    """Rédige et envoie une notification. Renvoie le nombre d'e-mails envoyés.

    La ligne reste verrouillée pendant l'envoi : deux envois simultanés (après la réponse et
    par la tâche planifiée) ne se doublent pas. L'appelant fait commit().
    """
    instant = instant or maintenant()
    notification = db.scalar(
        select(Notification)
        .where(Notification.id == notification_id, Notification.traitee_le.is_(None))
        .with_for_update(skip_locked=True)
        .execution_options(populate_existing=True)
    )
    if notification is None:  # déjà traitée, ou en cours d'envoi ailleurs
        return 0
    demande = db.get_one(Demande, notification.demande_id)
    offre = db.get(Offre, notification.offre_id) if notification.offre_id else None
    message = REDACTION[notification.evenement](db, demande, offre)
    if message is None:
        _clore(notification, Issue.SANS_OBJET, instant)
        return 0
    destinataires = [u for u in message.destinataires if _joignable(u)]
    if not destinataires:
        logger.warning(
            "Notification %s (%s) : personne à prévenir", notification.id, notification.evenement
        )
        _clore(notification, Issue.SANS_DESTINATAIRE, instant)
        return 0

    try:
        envoi = courriel()
        # Plusieurs opérateurs : un échec au milieu fait renvoyer aux premiers. Mieux vaut un
        # message en double qu'une demande que personne ne voit.
        for destinataire in destinataires:
            envoi.envoyer(destinataire.email, message.sujet, message.texte)
    except Exception:
        db.rollback()
        notification = db.get_one(
            Notification, notification_id, with_for_update=True, populate_existing=True
        )
        notification.echecs += 1
        if notification.echecs >= ECHECS_MAX:
            _clore(notification, Issue.ABANDONNEE, instant)
        db.commit()
        raise
    notification.destinataires = len(destinataires)
    _clore(notification, Issue.ENVOYEE, instant)
    return len(destinataires)


def envoyer_les_notifications(
    db: Session, courriel: Callable[[], EnvoiCourriel], instant: datetime | None = None
) -> Bilan:
    """Pour la tâche planifiée : les notifications que l'envoi immédiat n'a pas fait partir.

    `traites` compte les e-mails envoyés. `courriel` n'est appelé que s'il y a à envoyer.
    """
    instant = instant or maintenant()
    en_attente = db.scalars(
        select(Notification.id)
        .where(Notification.traitee_le.is_(None))
        .order_by(Notification.cree_le, Notification.id)
    ).all()
    return traiter_un_par_un(
        db, en_attente, lambda identifiant: traiter(db, identifiant, courriel, instant)
    )


def envoyer_apres_la_reponse(
    db: Session, courriel: Callable[[], EnvoiCourriel], notifications: list[Notification]
) -> None:
    """Envoi immédiat, une fois la réponse partie. Un échec attend la tâche planifiée."""
    # Les identifiants d'abord : un rollback ferait relire les objets.
    for identifiant in [notification.id for notification in notifications]:
        try:
            traiter(db, identifiant, courriel)
            db.commit()
        except Exception:
            db.rollback()
            logger.exception("Notification %s non envoyée : nouvel essai plus tard", identifiant)
