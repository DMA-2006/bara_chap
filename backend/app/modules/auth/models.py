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


class TentativeConnexion(Base):
    """Échecs de mot de passe pour une adresse SANS compte.

    Une adresse inconnue se bloque comme une vraie après plusieurs échecs : le blocage ne
    révèle donc pas qu'un compte existe. Les comptes, eux, comptent dans `utilisateur`.
    """

    __tablename__ = "tentative_connexion"

    email: Mapped[str] = mapped_column(String(254), primary_key=True)
    echecs_connexion: Mapped[int] = mapped_column(default=0, server_default="0")
    bloque_jusqu_au: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    maj_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)


class IdentiteGoogle(Base):
    """Le compte Google (son identifiant « sub », stable) rattaché à un compte BARA'CHAP."""

    __tablename__ = "identite_google"

    utilisateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("utilisateur.id"), primary_key=True
    )
    sub: Mapped[str] = mapped_column(String(255), unique=True)
    # Adresse donnée par Google lors du rattachement (elle peut changer ensuite chez Google).
    email: Mapped[str] = mapped_column(String(254))
    lie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)


class InscriptionGoogle(Base):
    """Adresse vérifiée par Google, en attente de la fin de l'inscription.

    Le navigateur ne reçoit qu'un jeton aléatoire, court et à usage unique : l'adresse et
    l'identifiant Google restent ici, jamais repris du corps de la requête.
    """

    __tablename__ = "inscription_google"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254))
    sub: Mapped[str] = mapped_column(String(255))
    empreinte: Mapped[str | None] = mapped_column(String(64), unique=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))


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
