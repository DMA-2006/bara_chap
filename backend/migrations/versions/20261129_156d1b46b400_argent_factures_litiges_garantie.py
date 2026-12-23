"""argent : factures, annulations, retenues et garantie

Revision ID: 156d1b46b400
Revises: 576dc90d968d
Create Date: 2026-11-29 03:01:21.698624
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "156d1b46b400"
down_revision: str | Sequence[str] | None = "576dc90d968d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PARAMETRES = (
    ("delai_paiement_client_jours", 3, "RG11 : délai de paiement d'une facture, en jours"),
    (
        "blocage_impaye_jours",
        15,
        "RG11 : nouvelles demandes bloquées si une facture est impayée depuis ce nombre de jours",
    ),
    (
        "delai_paiement_reparateur_heures",
        24,
        "RG10 : délai pour payer le réparateur après la validation (heures)",
    ),
    (
        "frais_deplacement_annulation",
        5000,
        "RG14 : frais dus si le client annule après l'affectation (FCFA)",
    ),
)

parametre = sa.table(
    "parametre",
    sa.column("cle", sa.String),
    sa.column("valeur", sa.Integer),
    sa.column("description", sa.String),
)


def _enum(nom: str, *valeurs: str) -> sa.Enum:
    return sa.Enum(*valeurs, name=nom, native_enum=False, create_constraint=True, length=30)


def _date(nom: str, obligatoire: bool = False) -> sa.Column:
    return sa.Column(nom, sa.DateTime(timezone=True), nullable=not obligatoire)


def _reference(table: str, colonne: str, cible: str, cle: str = "id") -> sa.ForeignKeyConstraint:
    nom = op.f(f"fk_{table}_{colonne}_{cible}")
    return sa.ForeignKeyConstraint([colonne], [f"{cible}.{cle}"], name=nom)


# Contraintes CHECK : Alembic ne détecte pas leurs changements, elles sont écrites ici.
def _remplacer_check(table: str, nom: str, condition: str) -> None:
    complet = op.f(f"ck_{table}_{nom}")
    op.drop_constraint(complet, table, type_="check")
    op.create_check_constraint(complet, table, condition)


def _creer_factures() -> None:
    op.create_table(
        "compteur_facture",
        sa.Column("annee", sa.Integer(), autoincrement=False, nullable=False),
        sa.Column("dernier", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("annee", name=op.f("pk_compteur_facture")),
    )
    op.create_table(
        "facture",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("annee", sa.Integer(), nullable=False),
        sa.Column("rang", sa.Integer(), nullable=False),
        sa.Column("numero", sa.String(length=20), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column("montant", sa.Integer(), nullable=False),
        sa.Column("client_nom", sa.String(length=160), nullable=False),
        sa.Column("client_adresse", sa.String(length=300), nullable=False),
        sa.Column("client_contact", sa.String(length=200), nullable=False),
        sa.Column("lignes", postgresql.JSONB(), nullable=False),
        sa.Column("emise_par", sa.Uuid(), nullable=False),
        _date("emise_le", obligatoire=True),
        _date("echeance_le", obligatoire=True),
        _date("payee_le"),
        sa.CheckConstraint("montant > 0", name=op.f("ck_facture_montant_positif")),
        _reference("facture", "demande_id", "demande"),
        _reference("facture", "emise_par", "utilisateur"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_facture")),
        sa.UniqueConstraint("annee", "rang", name=op.f("uq_facture_annee_rang")),
        sa.UniqueConstraint("demande_id", name=op.f("uq_facture_demande_id")),
        sa.UniqueConstraint("numero", name=op.f("uq_facture_numero")),
    )
    # Une facture émise ne change plus : seule sa date de paiement évolue.
    op.execute(
        """
        CREATE FUNCTION interdire_modification_facture() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            IF TG_OP = 'UPDATE'
               AND to_jsonb(NEW) - 'payee_le' = to_jsonb(OLD) - 'payee_le' THEN
                RETURN NEW;
            END IF;
            RAISE EXCEPTION 'une facture ne peut être ni modifiée ni supprimée';
        END
        $$
        """
    )
    op.execute(
        """
        CREATE TRIGGER facture_immuable
        BEFORE UPDATE OR DELETE ON facture
        FOR EACH ROW EXECUTE FUNCTION interdire_modification_facture()
        """
    )
    op.execute(
        """
        CREATE TRIGGER facture_non_vidable
        BEFORE TRUNCATE ON facture
        FOR EACH STATEMENT EXECUTE FUNCTION interdire_modification_facture()
        """
    )


def _creer_annulations() -> None:
    op.create_table(
        "annulation",
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column(
            "initiative", _enum("initiative", "client", "barachap", "litige"), nullable=False
        ),
        sa.Column("montant_retenu", sa.Integer(), nullable=False),
        sa.Column("retenue_max", sa.Integer(), nullable=False),
        sa.Column("ajustement_motif", sa.String(length=500), nullable=True),
        sa.Column("decidee_par", sa.Uuid(), nullable=False),
        _date("decidee_le", obligatoire=True),
        sa.CheckConstraint(
            "montant_retenu >= 0 AND montant_retenu <= retenue_max",
            name=op.f("ck_annulation_montant_borne"),
        ),
        _reference("annulation", "decidee_par", "utilisateur"),
        _reference("annulation", "demande_id", "demande"),
        sa.PrimaryKeyConstraint("demande_id", name=op.f("pk_annulation")),
    )


def _creer_retenues() -> None:
    def colonnes() -> list[sa.Column]:
        return [
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("reparateur_id", sa.Uuid(), nullable=False),
            sa.Column("demande_id", sa.Uuid(), nullable=False),
            sa.Column("montant", sa.Integer(), nullable=False),
            sa.Column("cle_envoi", sa.Uuid(), nullable=False),
            sa.Column("cree_par", sa.Uuid(), nullable=False),
            _date("cree_le", obligatoire=True),
            _date("annulee_le"),
        ]

    def contraintes(table: str) -> list:
        return [
            sa.CheckConstraint("montant > 0", name=op.f(f"ck_{table}_montant_positif")),
            _reference(table, "cree_par", "utilisateur"),
            _reference(table, "demande_id", "demande"),
            _reference(table, "reparateur_id", "reparateur", "utilisateur_id"),
            sa.PrimaryKeyConstraint("id", name=op.f(f"pk_{table}")),
            sa.UniqueConstraint(
                "cree_par", "cle_envoi", name=op.f(f"uq_{table}_cree_par_cle_envoi")
            ),
        ]

    op.create_table(
        "retenue",
        *colonnes(),
        sa.Column("motif", sa.String(length=500), nullable=False),
        sa.Column("annulation_motif", sa.String(length=500), nullable=True),
        sa.CheckConstraint(
            "(annulee_le IS NULL) = (annulation_motif IS NULL)",
            name=op.f("ck_retenue_annulation_complete"),
        ),
        *contraintes("retenue"),
    )
    op.create_table("imputation_retenue", *colonnes(), *contraintes("imputation_retenue"))
    for table in ("retenue", "imputation_retenue"):
        for colonne in ("demande_id", "reparateur_id"):
            op.create_index(op.f(f"ix_{table}_{colonne}"), table, [colonne])


def _creer_retours() -> None:
    table = "retour_garantie"
    op.create_table(
        table,
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("demande_id", sa.Uuid(), nullable=False),
        sa.Column("intervention_id", sa.Uuid(), nullable=False),
        sa.Column(
            "statut",
            _enum("statut", "signale", "planifie", "realise", "non_honore", "refuse"),
            nullable=False,
        ),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("signale_par", sa.Uuid(), nullable=False),
        _date("signale_le", obligatoire=True),
        sa.Column("consigne", sa.String(length=2000), nullable=True),
        _date("creneau_debut"),
        _date("creneau_fin"),
        sa.Column("planifie_par", sa.Uuid(), nullable=True),
        sa.Column("cloture_par", sa.Uuid(), nullable=True),
        _date("cloture_le"),
        sa.Column("cloture_motif", sa.String(length=500), nullable=True),
        sa.CheckConstraint(
            "statut NOT IN ('planifie', 'realise') OR "
            "(creneau_debut IS NOT NULL AND creneau_fin IS NOT NULL AND consigne IS NOT NULL)",
            name=op.f("ck_retour_garantie_planification_complete"),
        ),
        _reference(table, "cloture_par", "utilisateur"),
        _reference(table, "demande_id", "demande"),
        _reference(table, "intervention_id", "intervention"),
        _reference(table, "planifie_par", "utilisateur"),
        _reference(table, "signale_par", "utilisateur"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_retour_garantie")),
    )
    op.create_index(op.f("ix_retour_garantie_demande_id"), table, ["demande_id"])
    op.create_index(op.f("ix_retour_garantie_intervention_id"), table, ["intervention_id"])
    op.create_index(
        "uq_retour_ouvert",
        table,
        ["demande_id"],
        unique=True,
        postgresql_where=sa.text("statut IN ('signale', 'planifie')"),
    )


def _completer_interventions() -> None:
    for colonne in ("cout_main_oeuvre", "cout_materiaux"):
        op.add_column("intervention", sa.Column(colonne, sa.Integer(), nullable=True))
    # Les missions existantes reprennent les prix de leur offre ; si elle a été remise à
    # zéro depuis, ceux du devis qui reposait sur elle.
    for cout, prix in (
        ("cout_main_oeuvre", "prix_main_oeuvre"),
        ("cout_materiaux", "prix_materiaux"),
    ):
        op.execute(
            f"""
            UPDATE intervention AS i SET {cout} = COALESCE(
                (SELECT o.{prix} FROM offre_reparateur o WHERE o.id = i.offre_id),
                (SELECT d.{cout} FROM devis d WHERE d.offre_id = i.offre_id
                 ORDER BY d.cree_le DESC LIMIT 1),
                0)
            """
        )
        op.alter_column("intervention", cout, nullable=False)
    op.add_column(
        "intervention", sa.Column("indemnite", sa.Integer(), server_default="0", nullable=False)
    )
    op.add_column("intervention", _date("reprise_le"))
    op.create_check_constraint(
        op.f("ck_intervention_indemnite_positive"), "intervention", "indemnite >= 0"
    )
    _remplacer_check(
        "intervention", "mode_validation", "mode_validation IN ('client', 'auto', 'arbitrage')"
    )


def _completer_paiements() -> None:
    op.add_column("paiement", sa.Column("reparateur_id", sa.Uuid(), nullable=True))
    op.add_column("paiement", sa.Column("justificatif_id", sa.Uuid(), nullable=True))
    op.add_column("paiement", _date("annule_le"))
    op.add_column("paiement", sa.Column("annule_par", sa.Uuid(), nullable=True))
    op.add_column("paiement", sa.Column("annulation_motif", sa.String(length=500), nullable=True))
    for colonne, cible, cle in (
        ("reparateur_id", "reparateur", "utilisateur_id"),
        ("annule_par", "utilisateur", "id"),
        ("justificatif_id", "piece_jointe", "id"),
    ):
        op.create_foreign_key(
            op.f(f"fk_paiement_{colonne}_{cible}"), "paiement", cible, [colonne], [cle]
        )
    for nom, condition in (
        (
            "beneficiaire_coherent",
            "(reparateur_id IS NOT NULL) = (objet IN ('materiaux', 'main_oeuvre'))",
        ),
        ("justificatif_coherent", "(justificatif_id IS NOT NULL) = (objet = 'materiaux')"),
        (
            "annulation_complete",
            "(statut = 'annule') = (annule_le IS NOT NULL AND annule_par IS NOT NULL "
            "AND annulation_motif IS NOT NULL)",
        ),
    ):
        op.create_check_constraint(op.f(f"ck_paiement_{nom}"), "paiement", condition)
    op.create_index(op.f("ix_paiement_reparateur_id"), "paiement", ["reparateur_id"])
    # Un paiement annulé libère sa référence, pour être saisi correctement.
    op.drop_constraint(op.f("uq_paiement_reference_externe"), "paiement", type_="unique")
    op.create_index(
        "uq_paiement_reference_confirmee",
        "paiement",
        ["reference_externe"],
        unique=True,
        postgresql_where=sa.text("statut = 'confirme'"),
    )


def upgrade() -> None:
    _creer_factures()
    _creer_annulations()
    _creer_retenues()
    _creer_retours()
    _completer_interventions()
    _completer_paiements()
    op.bulk_insert(
        parametre,
        [{"cle": cle, "valeur": valeur, "description": texte} for cle, valeur, texte in PARAMETRES],
    )


def downgrade() -> None:
    op.execute(parametre.delete().where(parametre.c.cle.in_([cle for cle, _, _ in PARAMETRES])))

    # Ce que l'ancien schéma ne sait pas représenter est perdu.
    op.execute("DELETE FROM paiement WHERE statut = 'annule' OR objet <> 'acompte'")
    op.execute(
        "UPDATE intervention SET mode_validation = 'client' WHERE mode_validation = 'arbitrage'"
    )

    op.drop_index("uq_paiement_reference_confirmee", table_name="paiement")
    op.create_unique_constraint(
        op.f("uq_paiement_reference_externe"), "paiement", ["reference_externe"]
    )
    op.drop_index(op.f("ix_paiement_reparateur_id"), table_name="paiement")
    for nom in ("beneficiaire_coherent", "justificatif_coherent", "annulation_complete"):
        op.drop_constraint(op.f(f"ck_paiement_{nom}"), "paiement", type_="check")
    for nom in (
        "fk_paiement_justificatif_id_piece_jointe",
        "fk_paiement_annule_par_utilisateur",
        "fk_paiement_reparateur_id_reparateur",
    ):
        op.drop_constraint(op.f(nom), "paiement", type_="foreignkey")
    for colonne in (
        "annulation_motif",
        "annule_par",
        "annule_le",
        "justificatif_id",
        "reparateur_id",
    ):
        op.drop_column("paiement", colonne)

    _remplacer_check("intervention", "mode_validation", "mode_validation IN ('client', 'auto')")
    op.drop_constraint(op.f("ck_intervention_indemnite_positive"), "intervention", type_="check")
    for colonne in ("reprise_le", "indemnite", "cout_materiaux", "cout_main_oeuvre"):
        op.drop_column("intervention", colonne)

    for table in ("retour_garantie", "imputation_retenue", "retenue", "annulation", "facture"):
        op.drop_table(table)
    op.drop_table("compteur_facture")
    op.execute("DROP FUNCTION interdire_modification_facture()")
