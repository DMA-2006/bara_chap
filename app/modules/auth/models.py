import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur


class CodeOtp(Base):
    """Code envoyé par SMS. Seul le dernier code d'un numéro est accepté."""

    __tablename__ = "code_otp"
    __table_args__ = (
        Index("ix_code_otp_telephone_cree_le", "telephone", "cree_le"),
        Index("ix_code_otp_origine_cree_le", "origine", "cree_le"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    telephone: Mapped[str] = mapped_column(String(14))
    # Empreinte de l'adresse IP qui a demandé le code : jamais l'adresse elle-même.
    origine: Mapped[str | None] = mapped_column(String(64))
    empreinte: Mapped[str] = mapped_column(String(64))
    essais: Mapped[int] = mapped_column(default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    utilise_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Preuve temporaire que le numéro est vérifié, pour terminer une inscription.
    empreinte_inscription: Mapped[str | None] = mapped_column(String(64), unique=True)
    inscription_expire_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SessionUtilisateur(Base):
    __tablename__ = "session_utilisateur"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"), index=True)
    empreinte: Mapped[str] = mapped_column(String(64), unique=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoquee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    utilisateur: Mapped[Utilisateur] = relationship(lazy="joined")
