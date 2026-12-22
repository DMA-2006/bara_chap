"""Qui appelle, et en a-t-il le droit ? Toute route protégée passe par ici."""

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.modules.auth.models import SessionUtilisateur
from app.modules.auth.sessions import prolonger_session, trouver_session_active
from app.modules.comptes import capacites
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
    if prolonger_session(session):
        # Rien d'autre n'est encore en cours dans cette transaction : on valide tout de suite.
        db.commit()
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


def _refuser() -> ErreurMetier:
    return ErreurMetier(403, "acces_refuse", "Accès refusé")


# Le public est client et/ou prestataire selon ses capacités, pas selon son rôle : voir
# app/modules/comptes/capacites.py. Le personnel n'a aucune de ces capacités.
def exiger_client(utilisateur: UtilisateurCourant, db: DbSession) -> Utilisateur:
    if not capacites.est_client(db, utilisateur):
        raise _refuser()
    return utilisateur


def exiger_client_ou_interne(utilisateur: UtilisateurCourant, db: DbSession) -> Utilisateur:
    if not (capacites.est_interne(utilisateur) or capacites.est_client(db, utilisateur)):
        raise _refuser()
    return utilisateur


def exiger_prestataire(utilisateur: UtilisateurCourant, db: DbSession) -> Utilisateur:
    if not capacites.est_prestataire(db, utilisateur):
        raise _refuser()
    return utilisateur


def exiger_public(utilisateur: UtilisateurCourant) -> Utilisateur:
    """Un compte du public (client ou prestataire), jamais le personnel."""
    if capacites.est_interne(utilisateur):
        raise _refuser()
    return utilisateur


Admin = Annotated[Utilisateur, Depends(exiger_role(Role.ADMIN))]
# Personnel BARA'CHAP : l'administrateur peut tout ce que peut l'opérateur.
Interne = Annotated[Utilisateur, Depends(exiger_role(Role.OPERATEUR, Role.ADMIN))]
Client = Annotated[Utilisateur, Depends(exiger_client)]
ClientOuInterne = Annotated[Utilisateur, Depends(exiger_client_ou_interne)]
ReparateurConnecte = Annotated[Utilisateur, Depends(exiger_prestataire)]
Public = Annotated[Utilisateur, Depends(exiger_public)]
