"""Changer son mot de passe une fois connecté (PUT /moi/mot-de-passe).

- Compte avec mot de passe : l'ancien est exigé. Un ancien erroné compte comme un échec de
  connexion (même blocage) : on ne devine pas le mot de passe par cette route.
- Compte sans mot de passe (ouvert avec Google, ou plus ancien) : pas d'ancien à vérifier, donc
  la session doit être RÉCENTE (connexion de moins de quelques minutes). Un jeton volé ou un
  téléphone resté ouvert ne suffit pas à poser un mot de passe, qui donnerait ensuite un accès
  durable : il faut d'abord se reconnecter (Google ou code par e-mail).

Ensuite, toutes les AUTRES sessions du compte sont fermées ; celle-ci reste ouverte.
"""

import logging
import math
from datetime import datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.securite import hacher_mot_de_passe, verifier_mot_de_passe
from app.modules.auth.models import SessionUtilisateur
from app.modules.comptes.models import Utilisateur

logger = logging.getLogger(__name__)


def _bloque(jusqu_au: datetime) -> ErreurMetier:
    attente = max(1, math.ceil((jusqu_au - maintenant()).total_seconds()))
    return ErreurMetier(
        429,
        "compte_bloque",
        f"Trop d'essais : réessayez dans {math.ceil(attente / 60)} min",
        {"Retry-After": str(attente)},
    )


def _verifier_lancien(db: Session, compte: Utilisateur, ancien: str | None) -> None:
    reglages = get_settings()
    instant = maintenant()
    if compte.bloque_jusqu_au and compte.bloque_jusqu_au > instant:
        raise _bloque(compte.bloque_jusqu_au)
    if ancien is None:
        raise ErreurMetier(422, "ancien_mot_de_passe_requis", "Saisissez votre mot de passe actuel")
    # Comparaison en temps constant (scrypt puis hmac.compare_digest).
    if verifier_mot_de_passe(ancien, compte.mot_de_passe):
        return
    compte.echecs_connexion += 1
    if compte.echecs_connexion >= reglages.connexion_max_echecs:
        compte.echecs_connexion = 0
        compte.bloque_jusqu_au = instant + timedelta(minutes=reglages.connexion_blocage_minutes)
    db.commit()  # l'échec doit être compté
    logger.warning("Changement de mot de passe refusé : ancien mot de passe erroné")
    raise ErreurMetier(403, "mot_de_passe_incorrect", "Mot de passe actuel incorrect")


def _exiger_une_session_recente(session: SessionUtilisateur) -> None:
    minutes = get_settings().session_recente_minutes
    if maintenant() - session.cree_le > timedelta(minutes=minutes):
        raise ErreurMetier(
            403,
            "reconnexion_requise",
            f"Pour choisir un premier mot de passe, reconnectez-vous (Google ou code par e-mail) "
            f"puis revenez ici dans les {minutes} minutes",
        )


def changer(db: Session, session: SessionUtilisateur, ancien: str | None, nouveau: str) -> None:
    compte = db.scalars(
        select(Utilisateur)
        .where(Utilisateur.id == session.utilisateur_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).one()
    premier = compte.mot_de_passe is None
    if premier:
        _exiger_une_session_recente(session)
    else:
        _verifier_lancien(db, compte, ancien)

    compte.mot_de_passe = hacher_mot_de_passe(nouveau)
    compte.echecs_connexion = 0
    compte.bloque_jusqu_au = None
    db.execute(
        update(SessionUtilisateur)
        .where(
            SessionUtilisateur.utilisateur_id == compte.id,
            SessionUtilisateur.id != session.id,
            SessionUtilisateur.revoquee_le.is_(None),
        )
        .values(revoquee_le=maintenant())
    )
    db.commit()
    logger.info(
        "Mot de passe %s pour le compte %s ; autres sessions fermées",
        "choisi" if premier else "changé",
        compte.id,
    )
