"""inscription des reparateurs par eux-memes

Revision ID: 5af61dd42dbd
Revises: 1671ed3b5649
Create Date: 2026-12-03 10:53:51.325211
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "5af61dd42dbd"
down_revision: str | Sequence[str] | None = "1671ed3b5649"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

AVANT = "statut IN ('en_attente', 'valide', 'suspendu')"
APRES = "statut IN ('en_attente', 'a_examiner', 'refuse', 'valide', 'suspendu')"


def _statuts_admis(condition: str) -> None:
    # Alembic ne voit pas les changements de contraintes CHECK.
    op.drop_constraint(op.f("ck_reparateur_statut"), "reparateur", type_="check")
    op.create_check_constraint(op.f("ck_reparateur_statut"), "reparateur", condition)


def upgrade() -> None:
    _statuts_admis(APRES)
    op.create_table(
        "preuve_metier",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("reparateur_id", sa.Uuid(), nullable=False),
        sa.Column("cle_envoi", sa.Uuid(), nullable=False),
        sa.Column(
            "type",
            sa.Enum(
                "diplome",
                "attestation",
                "realisation",
                name="type",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("fichier_cle", sa.String(length=200), nullable=False),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["reparateur_id"],
            ["reparateur.utilisateur_id"],
            name=op.f("fk_preuve_metier_reparateur_id_reparateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_preuve_metier")),
        sa.UniqueConstraint(
            "reparateur_id", "cle_envoi", name=op.f("uq_preuve_metier_reparateur_id_cle_envoi")
        ),
    )
    op.create_index(op.f("ix_preuve_metier_reparateur_id"), "preuve_metier", ["reparateur_id"])
    op.add_column("reparateur", sa.Column("reference_nom", sa.String(length=120), nullable=True))
    op.add_column(
        "reparateur", sa.Column("reference_telephone", sa.String(length=14), nullable=True)
    )
    op.add_column("reparateur", sa.Column("inscrit_le", sa.DateTime(timezone=True), nullable=True))
    op.add_column("reparateur", sa.Column("envoye_le", sa.DateTime(timezone=True), nullable=True))
    op.add_column("reparateur", sa.Column("motif_refus", sa.String(length=500), nullable=True))


def downgrade() -> None:
    for colonne in (
        "motif_refus",
        "envoye_le",
        "inscrit_le",
        "reference_telephone",
        "reference_nom",
    ):
        op.drop_column("reparateur", colonne)
    op.drop_table("preuve_metier")
    # Les dossiers non admis redeviennent « en attente ».
    op.execute(
        "UPDATE reparateur SET statut = 'en_attente' WHERE statut IN ('a_examiner', 'refuse')"
    )
    _statuts_admis(AVANT)
