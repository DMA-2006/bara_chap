"""Sessions : un jeton aléatoire par connexion, révocable à tout moment.

Une session est glissante : tant qu'on se sert de l'application, on reste connecté. Chaque
visite repousse la fin à « maintenant + session_duree_jours » (au plus une écriture par jour),
sans jamais dépasser session_duree_max_jours après la connexion : au-delà, on se reconnecte.

Aucune fonction ne fait commit() : l'appelant valide avec le reste de son opération.
"""

import uuid
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.horloge import maintenant
from app.core.securite import empreinte_jeton, nouveau_jeton
from app.modules.auth.models import SessionUtilisateur


def ouvrir_session(db: Session, utilisateur_id: uuid.UUID) -> str:
    jeton = nouveau_jeton()
    db.add(
        SessionUtilisateur(
            utilisateur_id=utilisateur_id,
            empreinte=empreinte_jeton(jeton),
            expire_le=maintenant() + timedelta(days=get_settings().session_duree_jours),
        )
    )
    return jeton


def trouver_session_active(db: Session, jeton: str) -> SessionUtilisateur | None:
    session = db.scalar(
        select(SessionUtilisateur).where(
            SessionUtilisateur.empreinte == empreinte_jeton(jeton),
            SessionUtilisateur.revoquee_le.is_(None),
            SessionUtilisateur.expire_le > maintenant(),
        )
    )
    if session is None or not session.utilisateur.actif:
        return None
    return session


def prolonger_session(session: SessionUtilisateur) -> bool:
    """Repousse la fin d'une session utilisée. Vrai si elle a changé (à enregistrer)."""
    reglages = get_settings()
    instant = maintenant()
    nouvelle_fin = min(
        instant + timedelta(days=reglages.session_duree_jours),
        session.cree_le + timedelta(days=reglages.session_duree_max_jours),
    )
    if nouvelle_fin - session.expire_le < timedelta(days=1):
        return False
    session.expire_le = nouvelle_fin
    return True


def revoquer_sessions(db: Session, utilisateur_id: uuid.UUID) -> None:
    db.execute(
        update(SessionUtilisateur)
        .where(
            SessionUtilisateur.utilisateur_id == utilisateur_id,
            SessionUtilisateur.revoquee_le.is_(None),
        )
        .values(revoquee_le=maintenant())
    )
