from datetime import datetime

from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ExecutionTache(Base):
    """Dernière exécution de chaque tâche planifiée, pour voir si elles tournent."""

    __tablename__ = "execution_tache"

    nom: Mapped[str] = mapped_column(String(40), primary_key=True)
    debut_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    # Vide pendant l'exécution, ou si elle a été interrompue.
    fin_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reussie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    traites: Mapped[int] = mapped_column(default=0)
    echecs: Mapped[int] = mapped_column(default=0)
    erreur: Mapped[str | None] = mapped_column(String(300))
