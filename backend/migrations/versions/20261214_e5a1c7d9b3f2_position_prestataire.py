"""position du prestataire

Revision ID: e5a1c7d9b3f2
Revises: d3230ef010ed
Create Date: 2026-12-14 10:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e5a1c7d9b3f2"
down_revision: str | Sequence[str] | None = "d3230ef010ed"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("reparateur", sa.Column("latitude", sa.Double(), nullable=True))
    op.add_column("reparateur", sa.Column("longitude", sa.Double(), nullable=True))
    op.add_column("reparateur", sa.Column("position_precision_m", sa.Integer(), nullable=True))
    op.add_column(
        "reparateur",
        sa.Column("position_maj_le", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_check_constraint(
        op.f("ck_reparateur_position_complete"),
        "reparateur",
        "(latitude IS NULL) = (longitude IS NULL)",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_reparateur_position_complete"), "reparateur", type_="check")
    op.drop_column("reparateur", "position_maj_le")
    op.drop_column("reparateur", "position_precision_m")
    op.drop_column("reparateur", "longitude")
    op.drop_column("reparateur", "latitude")
