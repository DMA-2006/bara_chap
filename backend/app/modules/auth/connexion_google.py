"""« Continuer avec Google » : connexion d'un compte existant, ou début d'inscription.

Le compte Google est reconnu par son identifiant « sub » (stable, même si l'adresse change
chez Google). Une première connexion Google sur un compte ouvert par e-mail le rattache, mais
seulement quand Google fait autorité sur l'adresse (Gmail, ou domaine Google Workspace) :
pour une autre adresse, Google l'a vérifiée un jour, sans garantir qu'elle appartient encore
à la même personne.
"""

import logging
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.securite import empreinte_jeton, nouveau_jeton
from app.core.types import normaliser_courriel
from app.modules.auth.google import IdentiteGoogleVerifiee, jeton_refuse
from app.modules.auth.models import IdentiteGoogle, InscriptionGoogle
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes.models import Utilisateur

logger = logging.getLogger(__name__)

DOMAINES_GMAIL = frozenset({"gmail.com", "googlemail.com"})


@dataclass(frozen=True)
class InscriptionGoogleOuverte:
    jeton_inscription: str
    email: str
    nom: str | None


def google_fait_autorite(email: str, domaine: str | None) -> bool:
    partie_domaine = email.rpartition("@")[2]
    return partie_domaine in DOMAINES_GMAIL or (
        domaine is not None and partie_domaine == domaine.lower()
    )


def _deja_lie_ailleurs() -> ErreurMetier:
    return ErreurMetier(
        409, "google_deja_lie", "Ce compte BARA'CHAP est déjà lié à un autre compte Google"
    )


def _compte_du_sub(db: Session, sub: str) -> Utilisateur | None:
    lien = db.scalar(select(IdentiteGoogle).where(IdentiteGoogle.sub == sub))
    return db.get(Utilisateur, lien.utilisateur_id) if lien else None


def _rattacher(db: Session, utilisateur: Utilisateur, identite: IdentiteGoogleVerifiee) -> None:
    """Première connexion Google d'un compte ouvert par e-mail."""
    if db.get(IdentiteGoogle, utilisateur.id) is not None:
        raise _deja_lie_ailleurs()
    if not google_fait_autorite(utilisateur.email, identite.domaine):
        raise ErreurMetier(
            409,
            "google_non_rattachable",
            "Pour cette adresse, connectez-vous avec votre mot de passe ou un code par e-mail",
        )
    lier(db, utilisateur, identite.sub, utilisateur.email)
    logger.info("Compte Google rattaché à un compte existant")


def lier(db: Session, utilisateur: Utilisateur, sub: str, email: str) -> None:
    """Rattache le compte Google. Un même compte Google ne sert qu'à un seul compte."""
    db.add(IdentiteGoogle(utilisateur_id=utilisateur.id, sub=sub, email=email))
    try:
        db.flush()
    except IntegrityError as erreur:
        db.rollback()
        raise ErreurMetier(
            409, "google_deja_lie", "Ce compte Google est déjà lié à un autre compte"
        ) from erreur


def _ouvrir_inscription(
    db: Session, email: str, identite: IdentiteGoogleVerifiee
) -> InscriptionGoogleOuverte:
    jeton = nouveau_jeton()
    instant = maintenant()
    db.add(
        InscriptionGoogle(
            email=email,
            sub=identite.sub,
            empreinte=empreinte_jeton(jeton),
            cree_le=instant,
            expire_le=instant + timedelta(minutes=get_settings().inscription_duree_minutes),
        )
    )
    db.commit()
    return InscriptionGoogleOuverte(jeton_inscription=jeton, email=email, nom=identite.nom)


def connecter_avec_google(
    db: Session, identite: IdentiteGoogleVerifiee
) -> tuple[Utilisateur, str] | InscriptionGoogleOuverte:
    """Un jeton de session, ou de quoi terminer l'inscription si l'adresse est nouvelle."""
    try:
        email = normaliser_courriel(identite.email)
    except ValueError as erreur:
        raise jeton_refuse() from erreur

    utilisateur = _compte_du_sub(db, identite.sub)
    if utilisateur is None:
        utilisateur = db.scalar(
            select(Utilisateur).where(Utilisateur.email == email).with_for_update()
        )
        if utilisateur is None:
            return _ouvrir_inscription(db, email, identite)
        _rattacher(db, utilisateur, identite)

    if not utilisateur.actif:
        db.rollback()
        raise ErreurMetier(403, "compte_desactive", "Ce compte est désactivé")
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton
