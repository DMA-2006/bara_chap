"""Le compte d'envoi des e-mails, réglé par l'administrateur depuis l'application."""

import logging
import smtplib
import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints, model_validator
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.securite import chiffrer_secret, dechiffrer_secret
from app.core.types import Courriel, texte
from app.modules.auth.courriel import (
    CONTEXTE_CHIFFREMENT,
    CompteSmtp,
    envoi_pour,
    reglage_enregistre,
)
from app.modules.auth.models import ReglageCourriel

logger = logging.getLogger(__name__)

Fournisseur = Literal["gmail", "brevo", "autre"]
Securite = Literal["starttls", "ssl"]

# Serveurs connus : l'administrateur n'a qu'une adresse et un mot de passe à donner.
SERVEURS: dict[str, tuple[str, int, Securite]] = {
    "gmail": ("smtp.gmail.com", 587, "starttls"),
    "brevo": ("smtp-relay.brevo.com", 587, "starttls"),
}

MESSAGES_REFUS = {
    "gmail": "Gmail refuse l'adresse ou le mot de passe d'application. Vérifiez la validation "
    "en deux étapes et créez un nouveau mot de passe d'application.",
    "brevo": "Brevo refuse l'identifiant ou la clé SMTP.",
    "autre": "Le serveur refuse l'identifiant ou le mot de passe.",
}


class ReglageCourrielLu(BaseModel):
    source: Literal["administration", "serveur", "aucune"]
    fournisseur: Fournisseur | None = None
    utilisateur: str | None = None
    expediteur_nom: str | None = None
    expediteur_adresse: str | None = None
    hote: str | None = None
    port: int | None = None
    securite: Securite | None = None
    modifie_le: datetime | None = None


class ReglageCourrielSaisie(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fournisseur: Fournisseur
    utilisateur: texte(254)
    # Vide : on garde le mot de passe déjà enregistré.
    mot_de_passe: Annotated[str, StringConstraints(max_length=200)] = ""
    expediteur_nom: texte(80) = "BARA'CHAP"
    # Gmail : forcément l'adresse du compte. Ailleurs : une adresse autorisée chez le fournisseur.
    expediteur_adresse: Courriel | None = None
    hote: texte(200) | None = None
    port: int | None = None
    securite: Securite | None = None

    @model_validator(mode="after")
    def _serveur_connu_ou_complet(self) -> "ReglageCourrielSaisie":
        if self.fournisseur == "autre" and not (self.hote and self.port and self.securite):
            raise ValueError("Serveur, port et sécurité sont obligatoires pour un autre serveur")
        if self.port is not None and not 1 <= self.port <= 65535:
            raise ValueError("Port invalide")
        return self


class EssaiCourriel(BaseModel):
    destinataire: Courriel


def lire(db: Session) -> ReglageCourrielLu:
    reglage = reglage_enregistre(db)
    if reglage is not None:
        return ReglageCourrielLu(
            source="administration",
            fournisseur=reglage.fournisseur,  # type: ignore[arg-type]  # contrainte en base
            utilisateur=reglage.utilisateur,
            expediteur_nom=reglage.expediteur_nom,
            expediteur_adresse=reglage.expediteur_adresse,
            hote=reglage.hote,
            port=reglage.port,
            securite=reglage.securite,  # type: ignore[arg-type]  # contrainte en base
            modifie_le=reglage.modifie_le,
        )
    reglages = get_settings()
    if reglages.smtp_hote:
        return ReglageCourrielLu(source="serveur", hote=reglages.smtp_hote, port=reglages.smtp_port)
    return ReglageCourrielLu(source="aucune")


def _verifier_la_connexion(compte: CompteSmtp, fournisseur: str) -> None:
    """Se connecte et s'identifie, sans rien envoyer : un mauvais réglage n'est pas enregistré."""
    try:
        with compte.ouvrir():
            pass
    except smtplib.SMTPAuthenticationError as erreur:
        raise ErreurMetier(400, "identifiants_refuses", MESSAGES_REFUS[fournisseur]) from erreur
    except (OSError, smtplib.SMTPException) as erreur:
        logger.warning("Serveur d'e-mails injoignable : %s", type(erreur).__name__)
        raise ErreurMetier(
            502, "serveur_injoignable", "Le serveur d'e-mails ne répond pas. Réessayez."
        ) from erreur


def enregistrer(
    db: Session, saisie: ReglageCourrielSaisie, admin_id: uuid.UUID
) -> ReglageCourrielLu:
    existant = reglage_enregistre(db)
    # Les mots de passe d'application Google s'affichent par groupes de quatre lettres.
    mot_de_passe = saisie.mot_de_passe.replace(" ", "")
    if not mot_de_passe:
        if existant is None:
            raise ErreurMetier(400, "mot_de_passe_requis", "Le mot de passe est obligatoire")
        mot_de_passe = dechiffrer_secret(existant.mot_de_passe, CONTEXTE_CHIFFREMENT)

    hote, port, securite = SERVEURS.get(
        saisie.fournisseur, (saisie.hote or "", saisie.port or 0, saisie.securite or "starttls")
    )
    utilisateur = saisie.utilisateur.strip()
    if saisie.fournisseur == "gmail":
        utilisateur = utilisateur.lower()
        expediteur = utilisateur
    else:
        expediteur = saisie.expediteur_adresse or utilisateur
    compte = CompteSmtp(
        hote=hote,
        port=port,
        securite=securite,
        utilisateur=utilisateur,
        mot_de_passe=mot_de_passe,
        expediteur=expediteur,
        delai_secondes=get_settings().smtp_delai_secondes,
    )
    _verifier_la_connexion(compte, saisie.fournisseur)

    reglage = existant or ReglageCourriel(id=1)
    reglage.fournisseur = saisie.fournisseur
    reglage.hote, reglage.port, reglage.securite = hote, port, securite
    reglage.utilisateur = utilisateur
    reglage.mot_de_passe = chiffrer_secret(mot_de_passe, CONTEXTE_CHIFFREMENT)
    reglage.expediteur_nom = saisie.expediteur_nom
    reglage.expediteur_adresse = expediteur
    reglage.modifie_le = maintenant()
    reglage.modifie_par = admin_id
    db.add(reglage)
    db.commit()
    return lire(db)


def envoyer_un_essai(db: Session, destinataire: str) -> None:
    try:
        envoi_pour(db).envoyer(
            destinataire,
            "BARA'CHAP : e-mail de test",
            "Bonjour,\n\n"
            "Cet e-mail confirme que l'envoi des messages BARA'CHAP fonctionne.\n\n"
            "Les codes de vérification, les devis et les notifications partiront de cette adresse.",
        )
    except ErreurMetier:
        raise
    except smtplib.SMTPAuthenticationError as erreur:
        raise ErreurMetier(400, "identifiants_refuses", MESSAGES_REFUS["autre"]) from erreur
    except (OSError, smtplib.SMTPException) as erreur:
        logger.warning("Échec de l'e-mail de test : %s", type(erreur).__name__)
        raise ErreurMetier(
            502, "envoi_impossible", "L'e-mail de test n'est pas parti. Vérifiez le réglage."
        ) from erreur
