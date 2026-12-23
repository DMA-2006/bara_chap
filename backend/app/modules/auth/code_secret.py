"""Code secret à 4 chiffres, comme Wave : il confirme les actions sensibles.

Il est demandé pour accepter un devis et pour changer le numéro Mobile Money. Un compte qui
n'en a pas (compte ancien) n'est pas bloqué : le code n'est exigé que s'il existe.
"""

import math
import uuid
from datetime import datetime, timedelta
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.securite import hacher_mot_de_passe, verifier_mot_de_passe
from app.modules.comptes.models import Utilisateur

CodeSecret = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[0-9]{4}$"),
]


class ConfirmationParCode(BaseModel):
    """Corps facultatif d'une action sensible."""

    model_config = ConfigDict(extra="forbid")

    code_secret: CodeSecret | None = None


def empreinte(code: str) -> str:
    # Même empreinte que le mot de passe (scrypt salé) : 10 000 codes possibles, chaque
    # essai doit coûter cher hors ligne.
    return hacher_mot_de_passe(code)


def _bloque(jusqu_au: datetime) -> ErreurMetier:
    attente = max(1, math.ceil((jusqu_au - maintenant()).total_seconds()))
    minutes = math.ceil(attente / 60)
    return ErreurMetier(
        429,
        "code_secret_bloque",
        f"Trop d'erreurs de code secret : réessayez dans {minutes} min",
        {"Retry-After": str(attente)},
    )


def _verrouiller(db: Session, utilisateur_id: uuid.UUID) -> Utilisateur:
    # FOR UPDATE : des essais simultanés sont comptés un par un.
    return db.scalars(
        select(Utilisateur)
        .where(Utilisateur.id == utilisateur_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).one()


def verifier(db: Session, utilisateur: Utilisateur, code: str | None) -> None:
    """Contrôle le code avant une action sensible. Un essai raté est enregistré aussitôt."""
    if utilisateur.code_secret is None:
        return
    reglages = get_settings()
    compte = _verrouiller(db, utilisateur.id)
    if compte.code_secret is None:
        return
    instant = maintenant()
    if compte.code_secret_bloque_jusqu_au and compte.code_secret_bloque_jusqu_au > instant:
        raise _bloque(compte.code_secret_bloque_jusqu_au)
    if code is None:
        raise ErreurMetier(403, "code_secret_requis", "Saisissez votre code secret pour confirmer")
    if verifier_mot_de_passe(code, compte.code_secret):
        compte.echecs_code_secret = 0
        compte.code_secret_bloque_jusqu_au = None
        return

    compte.echecs_code_secret += 1
    restants = reglages.code_secret_max_echecs - compte.echecs_code_secret
    if restants <= 0:
        compte.echecs_code_secret = 0
        compte.code_secret_bloque_jusqu_au = instant + timedelta(
            minutes=reglages.code_secret_blocage_minutes
        )
        db.commit()  # l'échec doit être compté
        raise _bloque(compte.code_secret_bloque_jusqu_au)
    db.commit()
    essais = "essai" if restants == 1 else "essais"
    raise ErreurMetier(
        403,
        "code_secret_invalide",
        f"Code secret incorrect : encore {restants} {essais} avant le blocage",
    )


def definir(db: Session, utilisateur: Utilisateur, mot_de_passe: str, code: str) -> None:
    """Choisir ou changer son code secret, en prouvant qu'on connaît son mot de passe.

    Un mot de passe erroné compte comme un échec de connexion : on ne devine pas le mot de
    passe par cette route.
    """
    reglages = get_settings()
    compte = _verrouiller(db, utilisateur.id)
    instant = maintenant()
    if compte.bloque_jusqu_au and compte.bloque_jusqu_au > instant:
        attente = max(1, math.ceil((compte.bloque_jusqu_au - instant).total_seconds()))
        raise ErreurMetier(
            429,
            "compte_bloque",
            f"Trop d'essais : réessayez dans {math.ceil(attente / 60)} min",
            {"Retry-After": str(attente)},
        )
    if not verifier_mot_de_passe(mot_de_passe, compte.mot_de_passe):
        compte.echecs_connexion += 1
        if compte.echecs_connexion >= reglages.connexion_max_echecs:
            compte.echecs_connexion = 0
            compte.bloque_jusqu_au = instant + timedelta(minutes=reglages.connexion_blocage_minutes)
        db.commit()
        raise ErreurMetier(403, "mot_de_passe_incorrect", "Mot de passe incorrect")
    compte.echecs_connexion = 0
    compte.code_secret = empreinte(code)
    compte.echecs_code_secret = 0
    compte.code_secret_bloque_jusqu_au = None
    db.commit()
