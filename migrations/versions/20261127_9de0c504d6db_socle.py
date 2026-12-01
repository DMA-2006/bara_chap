"""socle

Revision ID: 9de0c504d6db
Revises:
Create Date: 2026-11-27 14:31:08.613983
"""

from collections.abc import Sequence

revision: str = "9de0c504d6db"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
