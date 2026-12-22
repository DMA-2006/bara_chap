"""moyen de paiement du reparateur

Revision ID: d5cc84876cc9
Revises: 95d0fc12166e
Create Date: 2026-12-21 17:50:09.862624
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d5cc84876cc9"
down_revision: str | Sequence[str] | None = "95d0fc12166e"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "reparateur",
        sa.Column(
            "moyen_paiement",
            sa.Enum(
                "wave",
                "orange_money",
                "mtn_money",
                "moov_money",
                name="moyen_mobile",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("reparateur", "moyen_paiement")
