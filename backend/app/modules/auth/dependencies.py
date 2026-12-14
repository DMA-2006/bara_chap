"""Qui appelle, et en a-t-il le droit ? Toute route protégée passe par ici."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.modules.auth.models import SessionUtilisateur
from app.modules.auth.sessions import trouver_session_active
from app.modules.comptes.models import Role, Utilisateur

_porteur = HTTPBearer(auto_error=False, description="Jeton reçu à la connexion")


def session_courante(
    identifiants: Annotated[HTTPAuthorizationCredentials | None, Depends(_porteur)],
    db: DbSession,
) -> SessionUtilisateur:
    session = trouver_session_active(db, identifiants.credentials) if identifiants else None
    if session is None:
        raise ErreurMetier(
            401, "non_authentifie", "Connexion requise", {"WWW-Authenticate": "Bearer"}
        )
    return session


SessionCourante = Annotated[SessionUtilisateur, Depends(session_courante)]


def utilisateur_courant(session: SessionCourante) -> Utilisateur:
    return session.utilisateur


UtilisateurCourant = Annotated[Utilisateur, Depends(utilisateur_courant)]


def exiger_role(*roles: Role) -> Callable[[Utilisateur], Utilisateur]:
    def verifier(utilisateur: UtilisateurCourant) -> Utilisateur:
        if utilisateur.role not in roles:
            raise ErreurMetier(403, "acces_refuse", "Accès refusé")
        return utilisateur

    return verifier


Admin = Annotated[Utilisateur, Depends(exiger_role(Role.ADMIN))]
# Personnel BARA'CHAP : l'administrateur peut tout ce que peut l'opérateur.
Interne = Annotated[Utilisateur, Depends(exiger_role(Role.OPERATEUR, Role.ADMIN))]
Client = Annotated[Utilisateur, Depends(exiger_role(Role.CLIENT))]
ClientOuInterne = Annotated[
    Utilisateur, Depends(exiger_role(Role.CLIENT, Role.OPERATEUR, Role.ADMIN))
]
ReparateurConnecte = Annotated[Utilisateur, Depends(exiger_role(Role.REPARATEUR))]
