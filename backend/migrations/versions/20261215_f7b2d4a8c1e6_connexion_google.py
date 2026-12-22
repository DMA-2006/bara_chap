"""connexion avec Google, et blocage des adresses sans compte

Revision ID: f7b2d4a8c1e6
Revises: e5a1c7d9b3f2
Create Date: 2026-12-15 12:28:32.495831
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "f7b2d4a8c1e6"
down_revision: str | Sequence[str] | None = "e5a1c7d9b3f2"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "inscription_google",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("sub", sa.String(length=255), nullable=False),
        sa.Column("empreinte", sa.String(length=64), nullable=True),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expire_le", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inscription_google")),
        sa.UniqueConstraint("empreinte", name=op.f("uq_inscription_google_empreinte")),
    )
    op.create_table(
        "tentative_connexion",
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("echecs_connexion", sa.Integer(), server_default="0", nullable=False),
        sa.Column("bloque_jusqu_au", sa.DateTime(timezone=True), nullable=True),
        sa.Column("maj_le", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("email", name=op.f("pk_tentative_connexion")),
    )
    op.create_table(
        "identite_google",
        sa.Column("utilisateur_id", sa.Uuid(), nullable=False),
        sa.Column("sub", sa.String(length=255), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("lie_le", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["utilisateur_id"],
            ["utilisateur.id"],
            name=op.f("fk_identite_google_utilisateur_id_utilisateur"),
        ),
        sa.PrimaryKeyConstraint("utilisateur_id", name=op.f("pk_identite_google")),
        sa.UniqueConstraint("sub", name=op.f("uq_identite_google_sub")),
    )


def downgrade() -> None:
    op.drop_table("identite_google")
    op.drop_table("tentative_connexion")
    op.drop_table("inscription_google")
