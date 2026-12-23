"""documents PDF dans les fils de messages

Revision ID: b8e4f2a6d913
Revises: d5cc84876cc9
Create Date: 2026-12-23 09:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "b8e4f2a6d913"
down_revision: str | Sequence[str] | None = "d5cc84876cc9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ANCIENS = "'photo', 'vocal'"
NOUVEAUX = "'photo', 'vocal', 'document'"


def _types(message: str, piece: str) -> None:
    op.drop_constraint(op.f("ck_message_type"), "message", type_="check")
    op.create_check_constraint(op.f("ck_message_type"), "message", f"type IN ('texte', {message})")
    op.drop_constraint(op.f("ck_piece_jointe_type"), "piece_jointe", type_="check")
    op.create_check_constraint(op.f("ck_piece_jointe_type"), "piece_jointe", f"type IN ({piece})")


def upgrade() -> None:
    op.add_column("piece_jointe", sa.Column("nom", sa.String(length=120), nullable=True))
    _types(NOUVEAUX, NOUVEAUX)


def downgrade() -> None:
    # Les documents n'existent pas dans le schéma précédent : leurs messages partent avec eux.
    op.execute("DELETE FROM piece_jointe WHERE type = 'document'")
    op.execute("DELETE FROM message WHERE type = 'document'")
    _types(ANCIENS, ANCIENS)
    op.drop_column("piece_jointe", "nom")
