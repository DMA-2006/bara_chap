"""comptes : particulier ou entreprise, photo de profil, code secret

Revision ID: a7c3e9f1b2d4
Revises: d81f4a3c6e25
Create Date: 2026-12-11 09:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a7c3e9f1b2d4"
down_revision: str | Sequence[str] | None = "d81f4a3c6e25"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TYPES = "('particulier', 'entreprise')"


def upgrade() -> None:
    # Les clients déjà inscrits sont des entreprises : c'était le seul parcours.
    op.add_column(
        "entreprise",
        sa.Column("type_client", sa.String(length=30), server_default="entreprise", nullable=False),
    )
    op.create_check_constraint("type_client", "entreprise", f"type_client IN {TYPES}")
    op.add_column("utilisateur", sa.Column("type_compte", sa.String(length=30), nullable=True))
    op.create_check_constraint("type_compte", "utilisateur", f"type_compte IN {TYPES}")
    op.add_column("utilisateur", sa.Column("photo_cle", sa.String(length=200), nullable=True))
    op.add_column("utilisateur", sa.Column("code_secret", sa.String(length=200), nullable=True))
    op.add_column(
        "utilisateur",
        sa.Column("echecs_code_secret", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column(
        "utilisateur",
        sa.Column("code_secret_bloque_jusqu_au", sa.DateTime(timezone=True), nullable=True),
    )
    # Les comptes clients existants deviennent des entreprises, les réparateurs restent
    # sans type (ils le choisiront dans leur compte).
    op.execute(
        "UPDATE utilisateur SET type_compte = 'entreprise' WHERE id IN "
        "(SELECT utilisateur_id FROM membre_entreprise)"
    )


def downgrade() -> None:
    op.drop_column("utilisateur", "code_secret_bloque_jusqu_au")
    op.drop_column("utilisateur", "echecs_code_secret")
    op.drop_column("utilisateur", "code_secret")
    op.drop_column("utilisateur", "photo_cle")
    op.drop_constraint(op.f("ck_utilisateur_type_compte"), "utilisateur", type_="check")
    op.drop_column("utilisateur", "type_compte")
    op.drop_constraint(op.f("ck_entreprise_type_client"), "entreprise", type_="check")
    op.drop_column("entreprise", "type_client")
