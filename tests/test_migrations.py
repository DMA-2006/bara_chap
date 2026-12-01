from alembic import command
from alembic.config import Config
from sqlalchemy import Engine


def test_migrations_can_be_reverted_and_replayed(engine: Engine, alembic_config: Config) -> None:
    command.downgrade(alembic_config, "base")
    command.upgrade(alembic_config, "head")


def test_models_and_migrations_match(engine: Engine, alembic_config: Config) -> None:
    # Échoue si un modèle a été modifié sans créer la migration correspondante.
    command.check(alembic_config)
