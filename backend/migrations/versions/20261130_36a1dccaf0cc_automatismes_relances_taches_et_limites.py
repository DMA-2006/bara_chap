"""automatismes : relances, tâches planifiées, indicateurs et limites d'envoi

Revision ID: 36a1dccaf0cc
Revises: 156d1b46b400
Create Date: 2026-11-30 00:13:17.530042
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "36a1dccaf0cc"
down_revision: str | Sequence[str] | None = "156d1b46b400"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PARAMETRES = (
    ("relance_1_jours", 3, "RG11 : première relance, en jours après la facture"),
    ("relance_2_jours", 7, "RG11 : seconde relance, en jours après la facture"),
    ("heure_ouverture", 8, "Début des heures ouvrées (relances, délai des devis)"),
    ("heure_fermeture", 18, "Fin des heures ouvrées"),
    ("jours_ouvres_par_semaine", 6, "Jours ouvrés à partir du lundi : 6 = du lundi au samedi"),
    ("cible_demandes_par_mois", 60, "Cible : demandes reçues par mois"),
    ("cible_acceptation_taux", 400, "Cible : devis acceptés sur devis envoyés (pour mille)"),
    (
        "cible_clients_fideles_taux",
        300,
        "Cible : clients qui refont une demande sous 60 jours (pour mille)",
    ),
    ("cible_delai_devis_minutes", 30, "Cible : délai médian demande-devis, en minutes ouvrées"),
    (
        "cible_delai_intervention_heures",
        24,
        "Cible : délai médian entre accord et intervention, en heures",
    ),
    (
        "cible_sans_retour_taux",
        900,
        "Cible : interventions validées sans retour sous garantie (pour mille)",
    ),
    ("cible_litiges_taux", 50, "Cible : dossiers passés en litige (pour mille)"),
    ("cible_reparateurs_actifs", 15, "Cible : réparateurs ayant fait une mission dans le mois"),
    ("cible_marge_taux", 250, "Cible : marge brute moyenne par intervention (pour mille)"),
    (
        "cible_delai_encaissement_jours",
        5,
        "Cible : délai moyen d'encaissement du solde, en jours",
    ),
)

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
        "execution_tache",
        sa.Column("nom", sa.String(length=40), nullable=False),
        _date("debut_le", obligatoire=True),
        _date("fin_le"),
        _date("reussie_le"),
        sa.Column("traites", sa.Integer(), nullable=False),
        sa.Column("echecs", sa.Integer(), nullable=False),
        sa.Column("erreur", sa.String(length=300), nullable=True),
        sa.PrimaryKeyConstraint("nom", name=op.f("pk_execution_tache")),
    )
    op.create_table(
        "relance_facture",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("facture_id", sa.Uuid(), nullable=False),
        sa.Column("rang", sa.Integer(), nullable=False),
        sa.Column("telephone", sa.String(length=14), nullable=False),
        sa.Column("message", sa.String(length=320), nullable=False),
        sa.Column("montant", sa.Integer(), nullable=False),
        _date("cree_le", obligatoire=True),
        _date("envoyee_le"),
        sa.ForeignKeyConstraint(
            ["facture_id"], ["facture.id"], name=op.f("fk_relance_facture_facture_id_facture")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_relance_facture")),
        sa.UniqueConstraint("facture_id", "rang", name=op.f("uq_relance_facture_facture_id_rang")),
    )
    op.add_column("code_otp", sa.Column("origine", sa.String(length=64), nullable=True))
    op.create_index("ix_code_otp_origine_cree_le", "code_otp", ["origine", "cree_le"])
    op.bulk_insert(
        parametre,
        [{"cle": cle, "valeur": valeur, "description": texte} for cle, valeur, texte in PARAMETRES],
    )


def downgrade() -> None:
    op.execute(parametre.delete().where(parametre.c.cle.in_([cle for cle, _, _ in PARAMETRES])))
    op.drop_index("ix_code_otp_origine_cree_le", table_name="code_otp")
    op.drop_column("code_otp", "origine")
    op.drop_table("relance_facture")
    op.drop_table("execution_tache")
