"""profils et marché : profil public des prestataires, réalisations, intérêts

Revision ID: c4b8d2e6f1a9
Revises: d81f4a3c6e25
Create Date: 2026-12-11 10:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "c4b8d2e6f1a9"
down_revision: str | Sequence[str] | None = "d81f4a3c6e25"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("reparateur", sa.Column("description", sa.String(length=600), nullable=True))
    op.add_column(
        "reparateur",
        sa.Column(
            "horaires",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
    )
    op.add_column(
        "reparateur",
        sa.Column("disponible", sa.Boolean(), server_default=sa.true(), nullable=False),
    )
    op.create_table(
        "photo_service",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("reparateur_id", sa.Uuid(), nullable=False),
        sa.Column("cle_envoi", sa.Uuid(), nullable=True),
        sa.Column("cle", sa.String(length=200), nullable=False),
        sa.Column("legende", sa.String(length=140), nullable=True),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["reparateur_id"],
            ["reparateur.utilisateur_id"],
            name=op.f("fk_photo_service_reparateur_id_reparateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_photo_service")),
        sa.UniqueConstraint(
            "reparateur_id", "cle_envoi", name=op.f("uq_photo_service_reparateur_id_cle_envoi")
        ),
    )
    op.create_index(
        op.f("ix_photo_service_reparateur_id"), "photo_service", ["reparateur_id"], unique=False
    )
    op.create_table(
        "interet_demande",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column("reparateur_id", sa.Uuid(), nullable=False),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["demande_id"], ["demande.id"], name=op.f("fk_interet_demande_demande_id_demande")
        ),
        sa.ForeignKeyConstraint(
            ["reparateur_id"],
            ["reparateur.utilisateur_id"],
            name=op.f("fk_interet_demande_reparateur_id_reparateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_interet_demande")),
        sa.UniqueConstraint(
            "demande_id",
            "reparateur_id",
            name=op.f("uq_interet_demande_demande_id_reparateur_id"),
        ),
    )
    op.create_index(
        op.f("ix_interet_demande_reparateur_id"),
        "interet_demande",
        ["reparateur_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_interet_demande_reparateur_id"), table_name="interet_demande")
    op.drop_table("interet_demande")
    op.drop_index(op.f("ix_photo_service_reparateur_id"), table_name="photo_service")
    op.drop_table("photo_service")
    op.drop_column("reparateur", "disponible")
    op.drop_column("reparateur", "horaires")
    op.drop_column("reparateur", "description")
