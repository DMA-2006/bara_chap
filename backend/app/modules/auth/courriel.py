"""Envoi des e-mails (SMTP) : codes de vérification, notifications, relances.

Le compte d'envoi se règle dans l'espace administrateur (table reglage_courriel) ; à défaut,
les variables SMTP_* du serveur servent.
"""

import logging
import smtplib
import ssl
from dataclasses import dataclass
from email.headerregistry import Address
from email.message import EmailMessage
from typing import Annotated, Protocol

from fastapi import Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.core.securite import dechiffrer_secret
from app.modules.auth.modele_courriel import en_html, images_jointes
from app.modules.auth.models import ReglageCourriel

logger = logging.getLogger(__name__)


class EnvoiCourriel(Protocol):
    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None: ...


class CourrielConsole:
    """Développement uniquement : le message s'affiche dans le terminal du serveur."""

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        # Niveau « warning » pour être visible sans configurer la journalisation.
        logger.warning("[E-mail de développement] %s : %s — %s", destinataire, sujet, texte)


CONTEXTE_CHIFFREMENT = "reglage_courriel"


@dataclass(frozen=True)
class CompteSmtp:
    hote: str
    port: int
    securite: str  # starttls, ssl ou aucune
    utilisateur: str
    mot_de_passe: str
    expediteur: str
    delai_secondes: int = 10

    @classmethod
    def depuis_les_reglages(cls, reglages: Settings) -> "CompteSmtp":
        return cls(
            hote=reglages.smtp_hote,
            port=reglages.smtp_port,
            securite=reglages.smtp_securite,
            utilisateur=reglages.smtp_utilisateur,
            mot_de_passe=reglages.smtp_mot_de_passe.get_secret_value(),
            expediteur=reglages.courriel_expediteur,
            delai_secondes=reglages.smtp_delai_secondes,
        )

    @classmethod
    def depuis_la_base(cls, reglage: ReglageCourriel, delai_secondes: int) -> "CompteSmtp":
        expediteur = Address(
            display_name=reglage.expediteur_nom, addr_spec=reglage.expediteur_adresse
        )
        return cls(
            hote=reglage.hote,
            port=reglage.port,
            securite=reglage.securite,
            utilisateur=reglage.utilisateur,
            mot_de_passe=dechiffrer_secret(reglage.mot_de_passe, CONTEXTE_CHIFFREMENT),
            expediteur=str(expediteur),
            delai_secondes=delai_secondes,
        )

    def ouvrir(self) -> smtplib.SMTP:
        """Connexion authentifiée au serveur, à fermer avec « with »."""
        contexte = ssl.create_default_context()
        if self.securite == "ssl":
            serveur: smtplib.SMTP = smtplib.SMTP_SSL(
                self.hote, self.port, timeout=self.delai_secondes, context=contexte
            )
        else:
            serveur = smtplib.SMTP(self.hote, self.port, timeout=self.delai_secondes)
        try:
            if self.securite == "starttls":
                serveur.starttls(context=contexte)
            if self.utilisateur:
                serveur.login(self.utilisateur, self.mot_de_passe)
        except BaseException:
            serveur.close()
            raise
        return serveur


class CourrielSmtp:
    def __init__(self, compte: CompteSmtp, contact_aide: str = "") -> None:
        self.compte = compte
        self.contact_aide = contact_aide

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        message = EmailMessage()
        message["From"] = self.compte.expediteur
        message["To"] = destinataire
        message["Subject"] = sujet
        message.set_content(texte)
        html = en_html(sujet, texte, self.contact_aide)
        message.add_alternative(html, subtype="html")
        # Les images sont jointes à la version HTML : rien à aller chercher ailleurs.
        version_html = message.get_payload()[-1]
        for cid, contenu in images_jointes(html).items():
            version_html.add_related(
                contenu,
                "image",
                "png",
                cid=f"<{cid}>",
                disposition="inline",
                filename=f"{cid.partition('@')[0]}.png",
            )
        with self.compte.ouvrir() as serveur:
            serveur.send_message(message)


class CourrielIndisponible:
    """Production sans serveur SMTP : chaque envoi échoue, rien ne finit dans les journaux.

    L'échec se produit à l'envoi et non à la préparation de la requête : une action qui
    prévient quelqu'un (nouvelle demande, devis…) reste possible, le message partira plus tard.
    """

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        raise ErreurMetier(503, "courriel_indisponible", "Envoi d'e-mails indisponible")


def reglage_enregistre(db: Session) -> ReglageCourriel | None:
    return db.scalar(select(ReglageCourriel))


def envoi_pour(db: Session) -> EnvoiCourriel:
    """Le compte réglé par l'administrateur, sinon celui des variables du serveur."""
    reglages = get_settings()
    reglage = reglage_enregistre(db)
    if reglage is not None:
        compte = CompteSmtp.depuis_la_base(reglage, reglages.smtp_delai_secondes)
        return CourrielSmtp(compte, reglages.contact_aide)
    if reglages.smtp_hote:
        return CourrielSmtp(CompteSmtp.depuis_les_reglages(reglages), reglages.contact_aide)
    # Sans serveur SMTP, en production, les codes ne doivent surtout pas finir dans les
    # journaux : mieux vaut refuser l'envoi.
    if reglages.environment == "prod":
        return CourrielIndisponible()
    return CourrielConsole()


def get_envoi_courriel(db: DbSession) -> EnvoiCourriel:
    return envoi_pour(db)


ServiceCourriel = Annotated[EnvoiCourriel, Depends(get_envoi_courriel)]
