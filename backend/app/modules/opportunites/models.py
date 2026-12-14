import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant


class InteretDemande(Base):
    """Un prestataire dit « Je suis intéressé » par un besoin publié."""

    __tablename__ = "interet_demande"
    __table_args__ = (UniqueConstraint("demande_id", "reparateur_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"))
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
