from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, MetaData, create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session

from app.core.config import get_settings

# Des noms de contraintes prévisibles permettent à Alembic de les modifier plus tard.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


@lru_cache
def get_engine() -> Engine:
    reglages = get_settings()
    options = (
        "-c timezone=utc"
        f" -c statement_timeout={reglages.db_delai_requete_ms}"
        # Une transaction oubliée ne garde pas ses verrous indéfiniment.
        " -c idle_in_transaction_session_timeout=60000"
    )
    return create_engine(
        reglages.database_url,
        pool_pre_ping=True,
        pool_size=reglages.db_pool_taille,
        max_overflow=reglages.db_pool_debordement,
        # Base saturée : mieux vaut répondre « réessayez » que faire attendre.
        pool_timeout=10,
        connect_args={"connect_timeout": 5, "options": options},
    )


def get_db() -> Iterator[Session]:
    """Une session par requête. Le code métier valide lui-même avec commit()."""
    with Session(get_engine(), expire_on_commit=False) as session:
        yield session


DbSession = Annotated[Session, Depends(get_db)]


def verrouiller(db: Session, nom: str) -> None:
    """Fait passer une par une les opérations de même nom, jusqu'à la fin de la transaction."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:nom))"), {"nom": nom})
