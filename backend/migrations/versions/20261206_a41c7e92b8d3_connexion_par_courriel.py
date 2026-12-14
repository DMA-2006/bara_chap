"""connexion par e-mail : l'adresse identifie le compte, le téléphone devient un contact

Revision ID: a41c7e92b8d3
Revises: 0e99fbff500a
Create Date: 2026-12-06 09:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "a41c7e92b8d3"
down_revision: str | Sequence[str] | None = "0e99fbff500a"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Les codes en attente étaient liés à un numéro : ils ne servent plus à rien.
    op.execute("DELETE FROM code_otp")
    op.drop_index("ix_code_otp_telephone_cree_le", table_name="code_otp")
    op.drop_column("code_otp", "telephone")
    op.add_column("code_otp", sa.Column("email", sa.String(length=254), nullable=False))
    op.create_index("ix_code_otp_email_cree_le", "code_otp", ["email", "cree_le"], unique=False)

    # Les comptes existants n'ont pas d'adresse : une adresse « .invalid » (réservée, elle
    # n'existe jamais) tient la place. Ces comptes se recréent avec une vraie adresse.
    op.add_column("utilisateur", sa.Column("email", sa.String(length=254), nullable=True))
    op.execute(
        "UPDATE utilisateur SET email = 'a-renseigner-' || replace(telephone, '+', '') "
        "|| '@barachap.invalid'"
    )
    op.alter_column("utilisateur", "email", nullable=False)
    op.create_unique_constraint(op.f("uq_utilisateur_email"), "utilisateur", ["email"])
    # Le téléphone est déclaré, pas vérifié : il n'identifie plus personne.
    op.drop_constraint(op.f("uq_utilisateur_telephone"), "utilisateur", type_="unique")

    # Les relances de paiement partent par e-mail. Celles déjà notées gardent leur ligne (une
    # relance ne se renvoie pas) : le destinataire d'alors était un numéro, sans adresse connue.
    op.add_column("relance_facture", sa.Column("email", sa.String(length=254), nullable=True))
    op.execute("UPDATE relance_facture SET email = 'historique@barachap.invalid'")
    op.alter_column("relance_facture", "email", nullable=False)
    op.drop_column("relance_facture", "telephone")


def downgrade() -> None:
    op.add_column(
        "relance_facture",
        sa.Column(
            "telephone", sa.String(length=14), nullable=False, server_default="+2250000000000"
        ),
    )
    op.alter_column("relance_facture", "telephone", server_default=None)
    op.drop_column("relance_facture", "email")

    op.create_unique_constraint(op.f("uq_utilisateur_telephone"), "utilisateur", ["telephone"])
    op.drop_constraint(op.f("uq_utilisateur_email"), "utilisateur", type_="unique")
    op.drop_column("utilisateur", "email")

    op.execute("DELETE FROM code_otp")
    op.drop_index("ix_code_otp_email_cree_le", table_name="code_otp")
    op.drop_column("code_otp", "email")
    op.add_column("code_otp", sa.Column("telephone", sa.String(length=14), nullable=False))
    op.create_index(
        "ix_code_otp_telephone_cree_le", "code_otp", ["telephone", "cree_le"], unique=False
    )
