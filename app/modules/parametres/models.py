import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Parametre(Base):
    """Valeur chiffrée d'une règle de gestion, modifiable par l'administrateur."""

    __tablename__ = "parametre"
    __table_args__ = (CheckConstraint("valeur >= 0", name="valeur_positive"),)

    cle: Mapped[str] = mapped_column(String(60), primary_key=True)
    valeur: Mapped[int]
    description: Mapped[str] = mapped_column(String(200))
    modifie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    modifie_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
