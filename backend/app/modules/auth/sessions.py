"""Sessions : un jeton aléatoire par connexion, révocable à tout moment.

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


def revoquer_sessions(db: Session, utilisateur_id: uuid.UUID) -> None:
    db.execute(
        update(SessionUtilisateur)
        .where(
            SessionUtilisateur.utilisateur_id == utilisateur_id,
            SessionUtilisateur.revoquee_le.is_(None),
        )
        .values(revoquee_le=maintenant())
    )
