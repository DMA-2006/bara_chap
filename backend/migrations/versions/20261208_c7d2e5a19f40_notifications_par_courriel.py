"""notifications par e-mail : nouvelle demande, devis, mission, travaux à valider

Revision ID: c7d2e5a19f40
Revises: a41c7e92b8d3
Create Date: 2026-12-08 09:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "c7d2e5a19f40"
down_revision: str | Sequence[str] | None = "a41c7e92b8d3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Table vide au départ : les dossiers déjà en cours ne déclenchent aucun e-mail.
    op.create_table(
        "notification",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column(
            "evenement",
            sa.Enum(
                "nouvelle_demande",
                "devis_envoye",
                "mission_affectee",
                "preuves_envoyees",
                name="evenement",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("traitee_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "issue",
            sa.Enum(
                "envoyee",
                "sans_objet",
                "sans_destinataire",
                "abandonnee",
                name="issue",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=True,
        ),
        sa.Column("destinataires", sa.Integer(), server_default="0", nullable=False),
        sa.Column("echecs", sa.Integer(), server_default="0", nullable=False),
        sa.CheckConstraint(
            "(traitee_le IS NULL) = (issue IS NULL)", name=op.f("ck_notification_issue_complete")
        ),
        sa.CheckConstraint(
            "echecs >= 0 AND destinataires >= 0", name=op.f("ck_notification_compteurs_positifs")
        ),
        sa.ForeignKeyConstraint(
            ["demande_id"], ["demande.id"], name=op.f("fk_notification_demande_id_demande")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notification")),
    )
    op.create_index(
        op.f("ix_notification_demande_id"), "notification", ["demande_id"], unique=False
    )
    op.create_index(
        "ix_notification_a_traiter",
        "notification",
        ["cree_le"],
        unique=False,
        postgresql_where=sa.text("traitee_le IS NULL"),
    )


def downgrade() -> None:
    op.drop_index(
        "ix_notification_a_traiter",
        table_name="notification",
        postgresql_where=sa.text("traitee_le IS NULL"),
    )
    op.drop_index(op.f("ix_notification_demande_id"), table_name="notification")
    op.drop_table("notification")
