"""diagnostic payant avant le devis

Revision ID: 1671ed3b5649
Revises: 36a1dccaf0cc
Create Date: 2026-12-03 01:00:39.370435
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "1671ed3b5649"
down_revision: str | Sequence[str] | None = "36a1dccaf0cc"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# À zéro tant que les montants ne sont pas décidés : aucun diagnostic ne se propose.
PARAMETRES = (
    ("diagnostic_prix_client", 0, "Prix du diagnostic payé par le client (0 : pas de diagnostic)"),
    ("diagnostic_part_reparateur", 0, "Part du réparateur pour la visite de diagnostic"),
)
ACTIFS = "statut IN ('propose', 'accepte', 'planifie', 'realise')"

parametre = sa.table(
    "parametre",
    sa.column("cle", sa.String),
    sa.column("valeur", sa.Integer),
    sa.column("description", sa.String),
)


def _date(nom: str, obligatoire: bool = False) -> sa.Column:
    return sa.Column(nom, sa.DateTime(timezone=True), nullable=not obligatoire)


def upgrade() -> None:
    op.create_table(
        "diagnostic",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column(
            "statut",
            sa.Enum(
                "propose",
                "accepte",
                "planifie",
                "realise",
                "refuse",
                "annule",
                name="statut",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("prix_client", sa.Integer(), nullable=False),
        sa.Column("part_reparateur", sa.Integer(), nullable=False),
        sa.Column("propose_par", sa.Uuid(), nullable=False),
        _date("propose_le", obligatoire=True),
        _date("repondu_le"),
        sa.Column("reparateur_id", sa.Uuid(), nullable=True),
        _date("creneau_debut"),
        _date("creneau_fin"),
        sa.Column("planifie_par", sa.Uuid(), nullable=True),
        _date("realise_le"),
        sa.Column("annulation_motif", sa.String(length=500), nullable=True),
        sa.CheckConstraint(
            "(statut = 'realise') = (realise_le IS NOT NULL)",
            name=op.f("ck_diagnostic_visite_datee"),
        ),
        sa.CheckConstraint(
            "statut NOT IN ('planifie', 'realise') OR (reparateur_id IS NOT NULL "
            "AND creneau_debut IS NOT NULL AND creneau_fin IS NOT NULL)",
            name=op.f("ck_diagnostic_visite_programmee"),
        ),
        sa.CheckConstraint(
            "part_reparateur > 0 AND part_reparateur < prix_client",
            name=op.f("ck_diagnostic_montants_coherents"),
        ),
        sa.ForeignKeyConstraint(
            ["demande_id"], ["demande.id"], name=op.f("fk_diagnostic_demande_id_demande")
        ),
        sa.ForeignKeyConstraint(
            ["planifie_par"],
            ["utilisateur.id"],
            name=op.f("fk_diagnostic_planifie_par_utilisateur"),
        ),
        sa.ForeignKeyConstraint(
            ["propose_par"], ["utilisateur.id"], name=op.f("fk_diagnostic_propose_par_utilisateur")
        ),
        sa.ForeignKeyConstraint(
            ["reparateur_id"],
            ["reparateur.utilisateur_id"],
            name=op.f("fk_diagnostic_reparateur_id_reparateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_diagnostic")),
    )
    op.create_index(op.f("ix_diagnostic_demande_id"), "diagnostic", ["demande_id"])
    op.create_index(op.f("ix_diagnostic_reparateur_id"), "diagnostic", ["reparateur_id"])
    op.create_index(
        "uq_diagnostic_actif",
        "diagnostic",
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text(ACTIFS),
    )
    op.add_column(
        "devis", sa.Column("cout_visite", sa.Integer(), server_default="0", nullable=False)
    )
    op.bulk_insert(
        parametre,
        [{"cle": cle, "valeur": valeur, "description": texte} for cle, valeur, texte in PARAMETRES],
    )


def downgrade() -> None:
    op.execute(parametre.delete().where(parametre.c.cle.in_([cle for cle, _, _ in PARAMETRES])))
    op.drop_column("devis", "cout_visite")
    op.drop_table("diagnostic")
