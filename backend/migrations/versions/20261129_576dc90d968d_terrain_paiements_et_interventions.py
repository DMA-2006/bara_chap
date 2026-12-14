"""terrain : paiements et interventions

Revision ID: 576dc90d968d
Revises: 1307c27f48ac
Create Date: 2026-11-29 01:03:05.217546
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "576dc90d968d"
down_revision: str | Sequence[str] | None = "1307c27f48ac"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PARAMETRES = (
    ("preuves_photos_min", 2, "RG8 : photos exigées avant, puis après les travaux"),
    ("validation_auto_heures", 48, "RG9 : sans réponse du client, validation automatique (heures)"),
    ("garantie_jours", 30, "RG13 : durée de la garantie après validation, en jours"),
)

parametre = sa.table(
    "parametre",
    sa.column("cle", sa.String),
    sa.column("valeur", sa.Integer),
    sa.column("description", sa.String),
)

# Contraintes CHECK : Alembic ne détecte pas leurs changements, elles sont écrites ici.
STATUTS_DEVIS_AVANT = "'envoye', 'accepte', 'refuse', 'expire', 'annule'"
STATUTS_DEVIS_APRES = STATUTS_DEVIS_AVANT + ", 'retire'"

PRIX_RENSEIGNES_AVANT = (
    "statut NOT IN ('proposee', 'retenue') OR (prix_main_oeuvre IS NOT NULL "
    "AND prix_materiaux IS NOT NULL AND delai_heures IS NOT NULL)"
)
PRIX_RENSEIGNES_APRES = (
    "statut NOT IN ('proposee', 'retenue') OR (prix_main_oeuvre IS NOT NULL "
    "AND prix_materiaux IS NOT NULL "
    "AND (delai_heures IS NOT NULL OR type = 'complementaire'))"
)
MAIN_OEUVRE_AVANT = "prix_main_oeuvre > 0"
MAIN_OEUVRE_APRES = (
    "prix_main_oeuvre > 0 OR (type = 'complementaire' AND prix_main_oeuvre = 0 "
    "AND prix_materiaux > 0)"
)


def _enum(nom: str, *valeurs: str) -> sa.Enum:
    return sa.Enum(*valeurs, name=nom, native_enum=False, create_constraint=True, length=30)


def _remplacer_check(table: str, nom: str, condition: str) -> None:
    complet = op.f(f"ck_{table}_{nom}")
    op.drop_constraint(complet, table, type_="check")
    op.create_check_constraint(complet, table, condition)


def upgrade() -> None:
    op.create_table(
        "paiement",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column("sens", _enum("sens", "entrant", "sortant"), nullable=False),
        sa.Column(
            "objet",
            _enum("objet", "acompte", "solde", "materiaux", "main_oeuvre", "remboursement"),
            nullable=False,
        ),
        sa.Column("montant", sa.Integer(), nullable=False),
        sa.Column("frais", sa.Integer(), nullable=False),
        sa.Column(
            "moyen",
            _enum(
                "moyen",
                "wave",
                "orange_money",
                "mtn_money",
                "moov_money",
                "especes",
                "virement",
                "cheque",
            ),
            nullable=False,
        ),
        sa.Column("reference_externe", sa.String(length=80), nullable=False),
        sa.Column("statut", _enum("statut", "confirme", "annule"), nullable=False),
        sa.Column("enregistre_par", sa.Uuid(), nullable=False),
        sa.Column("cree_le", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "(sens = 'entrant') = (objet IN ('acompte', 'solde'))",
            name=op.f("ck_paiement_sens_coherent"),
        ),
        sa.CheckConstraint("frais >= 0", name=op.f("ck_paiement_frais_positifs")),
        sa.CheckConstraint("montant > 0", name=op.f("ck_paiement_montant_positif")),
        sa.ForeignKeyConstraint(
            ["demande_id"], ["demande.id"], name=op.f("fk_paiement_demande_id_demande")
        ),
        sa.ForeignKeyConstraint(
            ["enregistre_par"],
            ["utilisateur.id"],
            name=op.f("fk_paiement_enregistre_par_utilisateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_paiement")),
        sa.UniqueConstraint("reference_externe", name=op.f("uq_paiement_reference_externe")),
    )
    op.create_index(op.f("ix_paiement_demande_id"), "paiement", ["demande_id"])

    op.add_column("demande", sa.Column("adresse", sa.String(length=300), nullable=True))
    op.add_column("demande", sa.Column("contact_nom", sa.String(length=120), nullable=True))
    op.add_column("demande", sa.Column("contact_telephone", sa.String(length=20), nullable=True))

    # Offres : un second type, pour les compléments.
    op.add_column(
        "offre_reparateur",
        sa.Column(
            "type",
            _enum("type", "initial", "complementaire"),
            server_default="initial",
            nullable=False,
        ),
    )
    op.drop_constraint(
        op.f("uq_offre_reparateur_demande_id_reparateur_id"), "offre_reparateur", type_="unique"
    )
    op.drop_index("uq_offre_reparateur_retenue", table_name="offre_reparateur")
    op.create_index(op.f("ix_offre_reparateur_demande_id"), "offre_reparateur", ["demande_id"])
    op.create_index(
        "uq_offre_consultation",
        "offre_reparateur",
        ["demande_id", "reparateur_id"],
        unique=True,
        postgresql_where=sa.text("type = 'initial'"),
    )
    op.create_index(
        "uq_offre_initiale_retenue",
        "offre_reparateur",
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text("statut = 'retenue' AND type = 'initial'"),
    )
    op.create_index(
        "uq_offre_complement_en_attente",
        "offre_reparateur",
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text("statut = 'proposee' AND type = 'complementaire'"),
    )
    _remplacer_check("offre_reparateur", "prix_renseignes", PRIX_RENSEIGNES_APRES)
    _remplacer_check("offre_reparateur", "main_oeuvre_positive", MAIN_OEUVRE_APRES)

    # Devis : objet lu par le client, retrait.
    op.add_column("devis", sa.Column("objet", sa.String(length=500), nullable=True))
    op.add_column("devis", sa.Column("retrait_motif", sa.String(length=500), nullable=True))
    op.add_column("devis", sa.Column("retire_par", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_devis_retire_par_utilisateur"), "devis", "utilisateur", ["retire_par"], ["id"]
    )
    _remplacer_check("devis", "statut", f"statut IN ({STATUTS_DEVIS_APRES})")
    op.create_check_constraint(
        op.f("ck_devis_complement_explique"), "devis", "type = 'initial' OR objet IS NOT NULL"
    )

    op.create_table(
        "intervention",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column("reparateur_id", sa.Uuid(), nullable=False),
        sa.Column("offre_id", sa.Uuid(), nullable=False),
        sa.Column("creneau_debut", sa.DateTime(timezone=True), nullable=False),
        sa.Column("creneau_fin", sa.DateTime(timezone=True), nullable=False),
        sa.Column("affectee_par", sa.Uuid(), nullable=False),
        sa.Column("affectee_le", sa.DateTime(timezone=True), nullable=False),
        sa.Column("debut_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fin_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("validee_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("mode_validation", _enum("mode_validation", "client", "auto"), nullable=True),
        sa.Column("fin_garantie_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("annulee_le", sa.DateTime(timezone=True), nullable=True),
        sa.Column("annulation_motif", sa.String(length=500), nullable=True),
        sa.Column("derogation_motif", sa.String(length=500), nullable=True),
        sa.Column("derogation_par", sa.Uuid(), nullable=True),
        sa.CheckConstraint(
            "(derogation_motif IS NULL) = (derogation_par IS NULL)",
            name=op.f("ck_intervention_derogation_complete"),
        ),
        sa.CheckConstraint(
            "(validee_le IS NULL) = (mode_validation IS NULL)",
            name=op.f("ck_intervention_validation_complete"),
        ),
        sa.CheckConstraint(
            "creneau_fin > creneau_debut", name=op.f("ck_intervention_creneau_coherent")
        ),
        sa.ForeignKeyConstraint(
            ["affectee_par"],
            ["utilisateur.id"],
            name=op.f("fk_intervention_affectee_par_utilisateur"),
        ),
        sa.ForeignKeyConstraint(
            ["demande_id"], ["demande.id"], name=op.f("fk_intervention_demande_id_demande")
        ),
        sa.ForeignKeyConstraint(
            ["derogation_par"],
            ["utilisateur.id"],
            name=op.f("fk_intervention_derogation_par_utilisateur"),
        ),
        sa.ForeignKeyConstraint(
            ["offre_id"],
            ["offre_reparateur.id"],
            name=op.f("fk_intervention_offre_id_offre_reparateur"),
        ),
        sa.ForeignKeyConstraint(
            ["reparateur_id"],
            ["reparateur.utilisateur_id"],
            name=op.f("fk_intervention_reparateur_id_reparateur"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_intervention")),
    )
    op.create_index(op.f("ix_intervention_demande_id"), "intervention", ["demande_id"])
    op.create_index(op.f("ix_intervention_reparateur_id"), "intervention", ["reparateur_id"])
    op.create_index(
        "uq_intervention_active",
        "intervention",
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text("annulee_le IS NULL"),
    )

    op.add_column("piece_jointe", sa.Column("intervention_id", sa.Uuid(), nullable=True))
    op.create_index(op.f("ix_piece_jointe_intervention_id"), "piece_jointe", ["intervention_id"])
    op.create_foreign_key(
        op.f("fk_piece_jointe_intervention_id_intervention"),
        "piece_jointe",
        "intervention",
        ["intervention_id"],
        ["id"],
    )
    op.create_check_constraint(
        op.f("ck_piece_jointe_preuve_rattachee"),
        "piece_jointe",
        "phase NOT IN ('avant', 'apres') OR intervention_id IS NOT NULL",
    )

    op.bulk_insert(
        parametre,
        [{"cle": cle, "valeur": valeur, "description": texte} for cle, valeur, texte in PARAMETRES],
    )


def downgrade() -> None:
    op.execute(parametre.delete().where(parametre.c.cle.in_([cle for cle, _, _ in PARAMETRES])))

    op.drop_constraint(op.f("ck_piece_jointe_preuve_rattachee"), "piece_jointe", type_="check")
    op.drop_constraint(
        op.f("fk_piece_jointe_intervention_id_intervention"), "piece_jointe", type_="foreignkey"
    )
    op.drop_index(op.f("ix_piece_jointe_intervention_id"), table_name="piece_jointe")
    op.drop_column("piece_jointe", "intervention_id")
    op.drop_table("intervention")
    op.drop_table("paiement")

    # Ce que l'ancien schéma ne sait pas représenter est perdu.
    op.execute("DELETE FROM devis WHERE type = 'complementaire'")
    op.execute("UPDATE devis SET statut = 'annule' WHERE statut = 'retire'")
    op.execute("DELETE FROM offre_reparateur WHERE type = 'complementaire'")

    op.drop_constraint(op.f("ck_devis_complement_explique"), "devis", type_="check")
    _remplacer_check("devis", "statut", f"statut IN ({STATUTS_DEVIS_AVANT})")
    op.drop_constraint(op.f("fk_devis_retire_par_utilisateur"), "devis", type_="foreignkey")
    op.drop_column("devis", "retire_par")
    op.drop_column("devis", "retrait_motif")
    op.drop_column("devis", "objet")

    _remplacer_check("offre_reparateur", "prix_renseignes", PRIX_RENSEIGNES_AVANT)
    _remplacer_check("offre_reparateur", "main_oeuvre_positive", MAIN_OEUVRE_AVANT)
    op.drop_index("uq_offre_complement_en_attente", table_name="offre_reparateur")
    op.drop_index("uq_offre_initiale_retenue", table_name="offre_reparateur")
    op.drop_index("uq_offre_consultation", table_name="offre_reparateur")
    op.drop_index(op.f("ix_offre_reparateur_demande_id"), table_name="offre_reparateur")
    op.create_index(
        "uq_offre_reparateur_retenue",
        "offre_reparateur",
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text("statut = 'retenue'"),
    )
    op.create_unique_constraint(
        op.f("uq_offre_reparateur_demande_id_reparateur_id"),
        "offre_reparateur",
        ["demande_id", "reparateur_id"],
    )
    op.drop_column("offre_reparateur", "type")

    op.drop_column("demande", "contact_telephone")
    op.drop_column("demande", "contact_nom")
    op.drop_column("demande", "adresse")
