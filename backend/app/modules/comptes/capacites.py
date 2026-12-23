"""Ce qu'un compte public peut faire : client, prestataire, ou les deux.

Le rôle (`Utilisateur.role`) distingue toujours le personnel (opérateur, administrateur) du
public. Pour le public, il ne dit que la première capacité choisie : un compte client peut
devenir prestataire, et inversement. Les droits se lisent donc ici :

- client : membre d'une entreprise (pour un particulier, l'« entreprise » est lui-même) ;
- prestataire : a une fiche de réparateur.
"""

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.modules.comptes.models import MembreEntreprise, Role, Utilisateur
from app.modules.reparateurs.models import Reparateur

INTERNES = (Role.OPERATEUR, Role.ADMIN)


def est_interne(utilisateur: Utilisateur) -> bool:
    return utilisateur.role in INTERNES


def est_client(db: Session, utilisateur: Utilisateur) -> bool:
    if est_interne(utilisateur):
        return False
    membre = exists().where(MembreEntreprise.utilisateur_id == utilisateur.id)
    return bool(db.scalar(select(membre)))


def est_prestataire(db: Session, utilisateur: Utilisateur) -> bool:
    if est_interne(utilisateur):
        return False
    return db.get(Reparateur, utilisateur.id) is not None


def role_client(utilisateur: Utilisateur) -> Role:
    """Le rôle sous lequel agit une personne sur une route « client ou personnel ».

    Ces routes ne laissent passer que le personnel et les clients : un compte public y agit
    toujours en client, même si sa première capacité était « prestataire ».
    """
    return utilisateur.role if est_interne(utilisateur) else Role.CLIENT
