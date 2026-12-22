"""suivi du reparateur en route

Revision ID: 95d0fc12166e
Revises: f7b2d4a8c1e6
Create Date: 2026-12-21 17:48:15.687978
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "95d0fc12166e"
down_revision: str | Sequence[str] | None = "f7b2d4a8c1e6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "position_en_route",
        sa.Column("intervention_id", sa.Uuid(), nullable=False),
        sa.Column("latitude", sa.Double(), nullable=False),
        sa.Column("longitude", sa.Double(), nullable=False),
        sa.Column("precision_m", sa.Integer(), nullable=True),
        sa.Column("depart_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("maj_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("arrete_le", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["intervention_id"],
            ["intervention.id"],
            name=op.f("fk_position_en_route_intervention_id_intervention"),
        ),
        sa.PrimaryKeyConstraint("intervention_id", name=op.f("pk_position_en_route")),
    )


def downgrade() -> None:
    op.drop_table("position_en_route")
