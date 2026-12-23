import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum


class StatutRetour(StrEnum):
    SIGNALE = "signale"
    PLANIFIE = "planifie"
    # Le réparateur est revenu et a réparé.
    REALISE = "realise"
    # Le réparateur n'est pas revenu : une retenue peut suivre (RG13).
    NON_HONORE = "non_honore"
    # La panne n'est pas couverte.
    REFUSE = "refuse"


RETOURS_OUVERTS = (StatutRetour.SIGNALE, StatutRetour.PLANIFIE)


class RetourGarantie(Base):
    """Une panne signalée sous garantie, et le retour gratuit du réparateur."""

    __tablename__ = "retour_garantie"
    __table_args__ = (
        CheckConstraint(
            "statut NOT IN ('planifie', 'realise') OR "
            "(creneau_debut IS NOT NULL AND creneau_fin IS NOT NULL AND consigne IS NOT NULL)",
            name="planification_complete",
        ),
        Index(
            "uq_retour_ouvert",
            "demande_id",
            unique=True,
            postgresql_where=text("statut IN ('signale', 'planifie')"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    intervention_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("intervention.id"), index=True)
    statut: Mapped[StatutRetour] = mapped_column(
        colonne_enum(StatutRetour, "statut"), default=StatutRetour.SIGNALE
    )
    # Les mots du client : jamais transmis tels quels au réparateur.
    description: Mapped[str] = mapped_column(Text)
    signale_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    signale_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    # Rédigée par BARA'CHAP pour le réparateur.
    consigne: Mapped[str | None] = mapped_column(String(2000))
    creneau_debut: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    creneau_fin: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    planifie_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    cloture_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    cloture_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cloture_motif: Mapped[str | None] = mapped_column(String(500))
