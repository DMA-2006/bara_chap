"""notifications : consultation d'un réparateur, travail en plus signalé

Revision ID: e3f8a6c04b27
Revises: c7d2e5a19f40
Create Date: 2026-12-08 12:00:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e3f8a6c04b27"
down_revision: str | Sequence[str] | None = "c7d2e5a19f40"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ANCIENS = ("nouvelle_demande", "devis_envoye", "mission_affectee", "preuves_envoyees")
NOUVEAUX = ("consultation", "complement_signale")


def _liste(valeurs: tuple[str, ...]) -> str:
    return ", ".join(f"'{valeur}'" for valeur in valeurs)


def upgrade() -> None:
    op.add_column("notification", sa.Column("offre_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        op.f("fk_notification_offre_id_offre_reparateur"),
        "notification",
        "offre_reparateur",
        ["offre_id"],
        ["id"],
    )
    op.drop_constraint(op.f("ck_notification_evenement"), "notification", type_="check")
    op.create_check_constraint(
        op.f("ck_notification_evenement"),
        "notification",
        f"evenement IN ({_liste(ANCIENS + NOUVEAUX)})",
    )
    op.create_check_constraint(
        op.f("ck_notification_offre_si_besoin"),
        "notification",
        f"(offre_id IS NOT NULL) = (evenement IN ({_liste(NOUVEAUX)}))",
    )


def downgrade() -> None:
    # Ces notifications n'ont pas d'équivalent dans le schéma précédent.
    op.execute(f"DELETE FROM notification WHERE evenement IN ({_liste(NOUVEAUX)})")
    op.drop_constraint(op.f("ck_notification_offre_si_besoin"), "notification", type_="check")
    op.drop_constraint(op.f("ck_notification_evenement"), "notification", type_="check")
    op.create_check_constraint(
        op.f("ck_notification_evenement"), "notification", f"evenement IN ({_liste(ANCIENS)})"
    )
    op.drop_constraint(
        op.f("fk_notification_offre_id_offre_reparateur"), "notification", type_="foreignkey"
    )
    op.drop_column("notification", "offre_id")
