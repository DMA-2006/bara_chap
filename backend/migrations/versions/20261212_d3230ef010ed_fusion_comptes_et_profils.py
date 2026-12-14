"""fusion comptes et profils

Revision ID: d3230ef010ed
Revises: a7c3e9f1b2d4, c4b8d2e6f1a9
Create Date: 2026-12-12 14:03:04.009023
"""

from collections.abc import Sequence

revision: str = "d3230ef010ed"
down_revision: str | Sequence[str] | None = ("a7c3e9f1b2d4", "c4b8d2e6f1a9")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
