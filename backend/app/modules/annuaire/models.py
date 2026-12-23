import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant


class PhotoService(Base):
    """Photo d'un travail déjà fait, montrée sur le profil public du prestataire."""

    __tablename__ = "photo_service"
    __table_args__ = (UniqueConstraint("reparateur_id", "cle_envoi"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    # Facultative : un renvoi après coupure avec la même clé ne crée pas de doublon.
    cle_envoi: Mapped[uuid.UUID | None]
    cle: Mapped[str] = mapped_column(String(200))
    legende: Mapped[str | None] = mapped_column(String(140))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
