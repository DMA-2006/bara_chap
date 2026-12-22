import time
from datetime import date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import text

from app.core.database import DbSession
from app.core.horloge import maintenant
from app.core.mesures import MESURES
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Admin
from app.modules.paiements.models import Moyen, Objet, Sens
from app.modules.taches import service as taches
from app.modules.tracabilite import journal, transactions
from app.modules.tracabilite.schemas import (
    MesureRoute,
    PageJournal,
    ResumeArgent,
    Sante,
    TransactionLue,
)

router = APIRouter(prefix="/admin", tags=["traçabilité"])


@router.get("/transactions", response_model=list[TransactionLue])
def lister_les_transactions(
    admin: Admin,
    db: DbSession,
    page: Pagination,
    sens: Sens | None = None,
    objet: Objet | None = None,
    moyen: Moyen | None = None,
    depuis: date | None = None,
    jusqu_au: date | None = None,
):
    """Chaque entrée et sortie d'argent, annulations comprises, la plus récente d'abord."""
    return transactions.lister(db, page.limite, page.decalage, sens, objet, moyen, depuis, jusqu_au)


@router.get("/transactions/resume", response_model=ResumeArgent)
def resumer_les_transactions(
    admin: Admin,
    db: DbSession,
    depuis: date | None = None,
    jusqu_au: date | None = None,
):
    """Par jour et par semaine (bougies), paiements confirmés seulement. 90 jours par défaut."""
    fin = jusqu_au or maintenant().date()
    return transactions.resumer(db, depuis or fin - timedelta(days=89), fin)


@router.get("/journal", response_model=PageJournal)
def lire_le_journal(
    admin: Admin,
    db: DbSession,
    avant: datetime | None = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
):
    """Qui a fait quoi, et quand : statuts, paiements, annulations, retenues."""
    return journal.lire(db, avant, limite)


@router.get("/sante", response_model=Sante)
def lire_la_sante(admin: Admin, db: DbSession):
    """L'API tient-elle le coup ? Mesures du processus qui répond, depuis son démarrage."""
    debut = time.perf_counter()
    try:
        db.execute(text("SELECT 1"))
        base_ok = True
    except Exception:  # noqa: BLE001 — l'écran de santé doit répondre même base coupée.
        base_ok = False
    base_ms = round((time.perf_counter() - debut) * 1000, 1)
    releves = [MesureRoute(**vars(r)) for r in MESURES.releves()]
    return Sante(
        demarre_le=MESURES.demarre_le,
        requetes=MESURES.requetes,
        erreurs_serveur=MESURES.erreurs_serveur,
        refus_client=MESURES.refus_client,
        p50_ms=MESURES.global_ms(50),
        p95_ms=MESURES.global_ms(95),
        base_ms=base_ms,
        base_ok=base_ok,
        routes_lentes=sorted(releves, key=lambda r: r.p95_ms, reverse=True)[:8],
        routes_en_erreur=sorted(
            (r for r in releves if r.erreurs), key=lambda r: r.erreurs, reverse=True
        )[:8],
        taches_en_retard=sum(1 for t in taches.lister(db) if t.en_retard),
    )
