import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.modules.comptes.models import Utilisateur


class CodeOtp(Base):
    """Code envoyé par e-mail. Seul le dernier code d'une adresse est accepté."""

    __tablename__ = "code_otp"
    __table_args__ = (
        Index("ix_code_otp_email_cree_le", "email", "cree_le"),
        Index("ix_code_otp_origine_cree_le", "origine", "cree_le"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254))
    # Empreinte de l'adresse IP qui a demandé le code : jamais l'adresse elle-même.
    origine: Mapped[str | None] = mapped_column(String(64))
    empreinte: Mapped[str] = mapped_column(String(64))
    essais: Mapped[int] = mapped_column(default=0)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    utilise_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Preuve temporaire que l'adresse est vérifiée, pour terminer une inscription.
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


class ReglageCourriel(Base):
    """Le compte qui envoie les e-mails, réglé par l'administrateur. Une seule ligne.

    Prioritaire sur les variables SMTP_* : on change de compte sans redéployer.
    """

    __tablename__ = "reglage_courriel"
    __table_args__ = (
        CheckConstraint("id = 1", name="une_seule_ligne"),
        CheckConstraint("fournisseur IN ('gmail', 'brevo', 'autre')", name="fournisseur_connu"),
        CheckConstraint("securite IN ('starttls', 'ssl')", name="securite_connue"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    fournisseur: Mapped[str] = mapped_column(String(20))
    hote: Mapped[str] = mapped_column(String(200))
    port: Mapped[int]
    securite: Mapped[str] = mapped_column(String(10))
    utilisateur: Mapped[str] = mapped_column(String(254))
    # Chiffré (AES-GCM, CLE_CHIFFREMENT) : une sauvegarde de la base ne le livre pas.
    mot_de_passe: Mapped[bytes] = mapped_column(LargeBinary)
    expediteur_nom: Mapped[str] = mapped_column(String(80))
    expediteur_adresse: Mapped[str] = mapped_column(String(254))
    modifie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    modifie_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
