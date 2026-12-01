"""Seul endroit où le statut d'une demande peut changer.

La table suit docs/transitions-statut.md ; un test compare les deux. Elle dit qui a
le droit de passer d'un statut à un autre. Les conditions propres à chaque action
(photos, devis, acompte…) sont vérifiées par l'action avant d'appeler changer_statut().
"""

import uuid
from dataclasses import dataclass
from enum import StrEnum

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.modules.comptes.models import Role
from app.modules.demandes.models import Demande, JournalStatut, Statut


class Acteur(StrEnum):
    CLIENT = "client"
    REPARATEUR = "reparateur"
    OPERATEUR = "operateur"
    ADMIN = "admin"
    SYSTEME = "systeme"


@dataclass(frozen=True)
class Regle:
    acteurs: frozenset[Acteur]
    motif_obligatoire: bool = False


def _par(*acteurs: Acteur, motif: bool = False) -> Regle:
    return Regle(frozenset(acteurs), motif)


S = Statut
CLIENT, REPARATEUR, ADMIN, SYSTEME = (
    Acteur.CLIENT,
    Acteur.REPARATEUR,
    Acteur.ADMIN,
    Acteur.SYSTEME,
)
# L'administrateur peut tout ce que peut l'opérateur.
INTERNE = (Acteur.OPERATEUR, Acteur.ADMIN)

# La création (T01) n'a pas de statut de départ : voir enregistrer_creation().
TRANSITIONS: dict[tuple[Statut, Statut], Regle] = {
    (S.NOUVELLE, S.EN_QUALIFICATION): _par(*INTERNE),  # T02
    (S.EN_QUALIFICATION, S.DEVIS_ENVOYE): _par(*INTERNE),  # T03
    (S.DEVIS_ENVOYE, S.ACCEPTEE): _par(SYSTEME),  # T04
    (S.DEVIS_ENVOYE, S.DEVIS_REFUSE): _par(CLIENT, SYSTEME),  # T05
    (S.DEVIS_REFUSE, S.EN_QUALIFICATION): _par(*INTERNE),  # T06
    (S.ACCEPTEE, S.AFFECTEE): _par(*INTERNE),  # T07
    (S.AFFECTEE, S.EN_COURS): _par(REPARATEUR),  # T08
    (S.EN_COURS, S.PREUVES_ENVOYEES): _par(REPARATEUR),  # T09
    (S.PREUVES_ENVOYEES, S.VALIDEE): _par(CLIENT, SYSTEME),  # T10
    (S.VALIDEE, S.FACTUREE): _par(ADMIN),  # T11
    (S.FACTUREE, S.CLOTUREE): _par(SYSTEME),  # T12
    (S.AFFECTEE, S.ACCEPTEE): _par(*INTERNE, motif=True),  # T13
    **{  # T14
        (depart, S.EN_LITIGE): _par(CLIENT, REPARATEUR, *INTERNE, motif=True)
        for depart in (S.AFFECTEE, S.EN_COURS, S.PREUVES_ENVOYEES)
    },
    (S.EN_LITIGE, S.AFFECTEE): _par(ADMIN),  # T15
    (S.EN_LITIGE, S.EN_COURS): _par(ADMIN),  # T16
    (S.EN_LITIGE, S.ACCEPTEE): _par(ADMIN),  # T17
    (S.EN_LITIGE, S.VALIDEE): _par(ADMIN),  # T18
    (S.EN_LITIGE, S.ANNULEE): _par(ADMIN),  # T19
    **{  # T20, T21, T22
        (depart, S.ANNULEE): _par(CLIENT, *INTERNE)
        for depart in (
            S.NOUVELLE,
            S.EN_QUALIFICATION,
            S.DEVIS_ENVOYE,
            S.DEVIS_REFUSE,
            S.ACCEPTEE,
            S.AFFECTEE,
        )
    },
    (S.DEVIS_ENVOYE, S.EN_QUALIFICATION): _par(*INTERNE, motif=True),  # T23
    (S.CLOTUREE, S.FACTUREE): _par(ADMIN, motif=True),  # T24
}


def acteur_de(role: Role) -> Acteur:
    return Acteur(role.value)


def verifier_transition(
    ancien: Statut, nouveau: Statut, acteur: Acteur, motif: str | None = None
) -> None:
    regle = TRANSITIONS.get((ancien, nouveau))
    if regle is None:
        raise ErreurMetier(
            409,
            "transition_interdite",
            f"Impossible de passer de {ancien.value} à {nouveau.value}",
        )
    if acteur not in regle.acteurs:
        raise ErreurMetier(403, "acces_refuse", "Accès refusé")
    if regle.motif_obligatoire and not (motif and motif.strip()):
        raise ErreurMetier(422, "motif_obligatoire", "Un motif est obligatoire")


def verrouiller_demande(db: Session, demande_id: uuid.UUID) -> Demande:
    """Verrouille la ligne et relit ses valeurs : deux actions simultanées se suivent."""
    demande = db.scalar(
        select(Demande)
        .where(Demande.id == demande_id)
        .with_for_update(key_share=True)
        .execution_options(populate_existing=True)
    )
    if demande is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    return demande


def enregistrer_creation(db: Session, demande: Demande, auteur_id: uuid.UUID) -> None:
    """T01 : première ligne du journal."""
    db.add(
        JournalStatut(
            demande_id=demande.id,
            ancien_statut=None,
            nouveau_statut=Statut.NOUVELLE,
            auteur_id=auteur_id,
        )
    )


def changer_statut(
    db: Session,
    demande_id: uuid.UUID,
    nouveau: Statut,
    acteur: Acteur,
    auteur_id: uuid.UUID | None,
    motif: str | None = None,
) -> Demande:
    """Vérifie, écrit le journal et change le statut. L'appelant fait commit()."""
    demande = verrouiller_demande(db, demande_id)
    verifier_transition(demande.statut, nouveau, acteur, motif)
    db.add(
        JournalStatut(
            demande_id=demande.id,
            ancien_statut=demande.statut,
            nouveau_statut=nouveau,
            auteur_id=auteur_id,
            motif=motif,
        )
    )
    demande.statut = nouveau
    db.flush()
    return demande
