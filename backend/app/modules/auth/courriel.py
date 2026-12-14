"""Envoi des codes de connexion par e-mail (SMTP)."""

import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Annotated, Protocol

from fastapi import Depends

from app.core.config import Settings, get_settings
from app.core.errors import ErreurMetier
from app.modules.auth.modele_courriel import en_html, images_jointes

logger = logging.getLogger(__name__)


class EnvoiCourriel(Protocol):
    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None: ...


class CourrielConsole:
    """Développement uniquement : le message s'affiche dans le terminal du serveur."""

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        # Niveau « warning » pour être visible sans configurer la journalisation.
        logger.warning("[E-mail de développement] %s : %s — %s", destinataire, sujet, texte)


class CourrielSmtp:
    def __init__(self, reglages: Settings) -> None:
        self.reglages = reglages

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        reglages = self.reglages
        message = EmailMessage()
        message["From"] = reglages.courriel_expediteur
        message["To"] = destinataire
        message["Subject"] = sujet
        message.set_content(texte)
        html = en_html(sujet, texte, reglages.contact_aide)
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

        contexte = ssl.create_default_context()
        if reglages.smtp_securite == "ssl":
            serveur = smtplib.SMTP_SSL(
                reglages.smtp_hote,
                reglages.smtp_port,
                timeout=reglages.smtp_delai_secondes,
                context=contexte,
            )
        else:
            serveur = smtplib.SMTP(
                reglages.smtp_hote, reglages.smtp_port, timeout=reglages.smtp_delai_secondes
            )
        with serveur:
            if reglages.smtp_securite == "starttls":
                serveur.starttls(context=contexte)
            if reglages.smtp_utilisateur:
                serveur.login(
                    reglages.smtp_utilisateur, reglages.smtp_mot_de_passe.get_secret_value()
                )
            serveur.send_message(message)


class CourrielIndisponible:
    """Production sans serveur SMTP : chaque envoi échoue, rien ne finit dans les journaux.

    L'échec se produit à l'envoi et non à la préparation de la requête : une action qui
    prévient quelqu'un (nouvelle demande, devis…) reste possible, le message partira plus tard.
    """

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        raise ErreurMetier(503, "courriel_indisponible", "Envoi d'e-mails indisponible")


def get_envoi_courriel() -> EnvoiCourriel:
    reglages = get_settings()
    if reglages.smtp_hote:
        return CourrielSmtp(reglages)
    # Sans serveur SMTP, en production, les codes ne doivent surtout pas finir dans les
    # journaux : mieux vaut refuser l'envoi.
    if reglages.environment == "prod":
        return CourrielIndisponible()
    return CourrielConsole()


ServiceCourriel = Annotated[EnvoiCourriel, Depends(get_envoi_courriel)]
