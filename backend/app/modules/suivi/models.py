import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant


class PositionEnRoute(Base):
    """Où est le réparateur en route vers le client.

    Une ligne par intervention, réécrite à chaque envoi : aucun historique des
    déplacements n'est gardé. La tâche « effacer-trajets » retire les trajets finis.
    """

    __tablename__ = "position_en_route"

    intervention_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("intervention.id"), primary_key=True
    )
    latitude: Mapped[float]
    longitude: Mapped[float]
    precision_m: Mapped[int | None]
    depart_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    arrete_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
