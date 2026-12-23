"""connexion par mot de passe : empreinte et blocage après plusieurs échecs

Revision ID: b5e1c9d27a64
Revises: e3f8a6c04b27
Create Date: 2026-12-10 21:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b5e1c9d27a64"
down_revision: str | Sequence[str] | None = "e3f8a6c04b27"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("utilisateur", sa.Column("mot_de_passe", sa.String(length=200), nullable=True))
    op.add_column(
        "utilisateur",
        sa.Column("echecs_connexion", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column(
        "utilisateur", sa.Column("bloque_jusqu_au", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("utilisateur", "bloque_jusqu_au")
    op.drop_column("utilisateur", "echecs_connexion")
    op.drop_column("utilisateur", "mot_de_passe")
