import uuid
from datetime import date, datetime
from enum import StrEnum

from pydantic import BaseModel

from app.modules.demandes.models import Statut
from app.modules.paiements.models import Moyen, Objet, Sens, StatutPaiement

# Transactions


class TransactionLue(BaseModel):
    """Une entrée ou une sortie d'argent, avec qui l'a saisie et, le cas échéant, annulée."""

    id: uuid.UUID
    cree_le: datetime
    sens: Sens
    objet: Objet
    montant: int
    frais: int
    moyen: Moyen
    reference_externe: str
    statut: StatutPaiement
    demande_id: uuid.UUID
    demande_reference: str
    reparateur_nom: str | None
    enregistre_par_nom: str
    annule_le: datetime | None
    annule_par_nom: str | None
    annulation_motif: str | None


class JourArgent(BaseModel):
    jour: date
    entrant: int
    sortant: int
    nombre: int


class Bougie(BaseModel):
    """Une semaine d'encaissements : premier et dernier jour, meilleur et plus faible jour."""

    debut: date
    ouverture: int
    cloture: int
    haut: int
    bas: int
    total: int
    meilleur_jour: date


class TotauxArgent(BaseModel):
    entrant: int
    sortant: int
    frais: int
    # Entrant moins sortant : ce qui reste chez BARA'CHAP sur la période.
    net: int
    nombre: int
    annules: int


class ResumeArgent(BaseModel):
    depuis: date
    jusqu_au: date
    jours: list[JourArgent]
    semaines: list[Bougie]
    totaux: TotauxArgent


# Journal


class GenreEntree(StrEnum):
    STATUT = "statut"
    PAIEMENT = "paiement"
    ANNULATION_PAIEMENT = "annulation_paiement"
    RETENUE = "retenue"


class EntreeJournal(BaseModel):
    quand: datetime
    genre: GenreEntree
    # Vide : la plateforme elle-même (tâche planifiée).
    auteur_nom: str | None
    demande_id: uuid.UUID
    demande_reference: str
    ancien_statut: Statut | None = None
    nouveau_statut: Statut | None = None
    sens: Sens | None = None
    objet: Objet | None = None
    montant: int | None = None
    moyen: Moyen | None = None
    motif: str | None = None


class PageJournal(BaseModel):
    entrees: list[EntreeJournal]
    # À passer en « avant » pour la page suivante ; vide à la fin du journal.
    suivant: datetime | None


# Santé


class MesureRoute(BaseModel):
    route: str
    requetes: int
    erreurs: int
    p50_ms: float
    p95_ms: float


class Sante(BaseModel):
    """Mesures du processus qui répond : chaque processus de l'API compte les siennes."""

    demarre_le: datetime
    requetes: int
    erreurs_serveur: int
    refus_client: int
    p50_ms: float
    p95_ms: float
    base_ms: float
    base_ok: bool
    routes_lentes: list[MesureRoute]
    routes_en_erreur: list[MesureRoute]
    taches_en_retard: int
