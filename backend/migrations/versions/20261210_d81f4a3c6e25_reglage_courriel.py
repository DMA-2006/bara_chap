"""réglage de l'envoi des e-mails depuis l'espace administrateur

Revision ID: d81f4a3c6e25
Revises: b5e1c9d27a64
Create Date: 2026-12-10 23:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "d81f4a3c6e25"
down_revision: str | Sequence[str] | None = "b5e1c9d27a64"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reglage_courriel",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("fournisseur", sa.String(length=20), nullable=False),
        sa.Column("hote", sa.String(length=200), nullable=False),
        sa.Column("port", sa.Integer(), nullable=False),
        sa.Column("securite", sa.String(length=10), nullable=False),
        sa.Column("utilisateur", sa.String(length=254), nullable=False),
        sa.Column("mot_de_passe", sa.LargeBinary(), nullable=False),
        sa.Column("expediteur_nom", sa.String(length=80), nullable=False),
        sa.Column("expediteur_adresse", sa.String(length=254), nullable=False),
        sa.Column("modifie_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("modifie_par", sa.Uuid(), nullable=True),
        sa.CheckConstraint("id = 1", name=op.f("ck_reglage_courriel_une_seule_ligne")),
        sa.CheckConstraint(
            "fournisseur IN ('gmail', 'brevo', 'autre')",
            name=op.f("ck_reglage_courriel_fournisseur_connu"),
        ),
        sa.CheckConstraint(
            "securite IN ('starttls', 'ssl')", name=op.f("ck_reglage_courriel_securite_connue")
        ),
        sa.ForeignKeyConstraint(
            ["modifie_par"],
            ["utilisateur.id"],
            name=op.f("fk_reglage_courriel_modifie_par_utilisateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reglage_courriel")),
    )


def downgrade() -> None:
    op.drop_table("reglage_courriel")
