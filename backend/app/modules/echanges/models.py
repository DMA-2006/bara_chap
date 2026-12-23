import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.comptes.models import Role, Utilisateur


class Canal(StrEnum):
    CLIENT = "client"
    REPARATEUR = "reparateur"


class TypeMessage(StrEnum):
    TEXTE = "texte"
    PHOTO = "photo"
    VOCAL = "vocal"
    DOCUMENT = "document"


class TypePiece(StrEnum):
    PHOTO = "photo"
    VOCAL = "vocal"
    # Seulement dans un fil de messages : un PDF (devis, facture, plan…).
    DOCUMENT = "document"


class Phase(StrEnum):
    DEMANDE = "demande"
    AVANT = "avant"
    APRES = "apres"
    JUSTIFICATIF = "justificatif"
    # Fichier envoyé dans un fil : sa visibilité suit celle du message.
    MESSAGE = "message"


class Message(Base):
    __tablename__ = "message"
    __table_args__ = (
        # Un fil réparateur appartient à un seul réparateur ; le fil client à aucun.
        CheckConstraint(
            "(canal = 'reparateur') = (reparateur_id IS NOT NULL)", name="canal_coherent"
        ),
        CheckConstraint("type <> 'texte' OR contenu IS NOT NULL", name="texte_non_vide"),
        UniqueConstraint("auteur_id", "cle_envoi"),
        Index("ix_message_fil", "demande_id", "canal", "reparateur_id", "numero"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # Croissant dans une demande : permet de ne relire que les nouveaux messages.
    numero: Mapped[int] = mapped_column(BigInteger, Identity(), unique=True)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"))
    auteur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    canal: Mapped[Canal] = mapped_column(colonne_enum(Canal, "canal"))
    reparateur_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    type: Mapped[TypeMessage] = mapped_column(colonne_enum(TypeMessage, "type"))
    contenu: Mapped[str | None] = mapped_column(Text)
    cle_envoi: Mapped[uuid.UUID]
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)

    auteur: Mapped[Utilisateur] = relationship(lazy="selectin")
    piece_jointe: Mapped["PieceJointe | None"] = relationship(
        back_populates="message", lazy="selectin"
    )

    @property
    def emetteur(self) -> str:
        # Le client et le réparateur parlent à BARA'CHAP, pas à une personne nommée.
        if self.auteur.role in (Role.OPERATEUR, Role.ADMIN):
            return "barachap"
        # Un compte client et prestataire parle en client dans le fil client.
        return Role.CLIENT.value if self.canal == Canal.CLIENT else Role.REPARATEUR.value


class PieceJointe(Base):
    __tablename__ = "piece_jointe"
    __table_args__ = (
        CheckConstraint("(phase = 'message') = (message_id IS NOT NULL)", name="phase_coherente"),
        CheckConstraint(
            "phase NOT IN ('avant', 'apres') OR intervention_id IS NOT NULL",
            name="preuve_rattachee",
        ),
        UniqueConstraint("auteur_id", "cle_envoi"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    message_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("message.id"), unique=True)
    # Pour les preuves : celles d'un réparateur remplacé ne comptent plus.
    intervention_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("intervention.id"), index=True
    )
    auteur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    type: Mapped[TypePiece] = mapped_column(colonne_enum(TypePiece, "type"))
    phase: Mapped[Phase] = mapped_column(colonne_enum(Phase, "phase"))
    cle_stockage: Mapped[str] = mapped_column(String(200), unique=True)
    type_mime: Mapped[str] = mapped_column(String(40))
    taille: Mapped[int]
    # Le nom d'un document, nettoyé (nom_de_document) ; pas de nom pour une photo ou un vocal.
    nom: Mapped[str | None] = mapped_column(String(120))
    cle_envoi: Mapped[uuid.UUID]
    # Heure de réception par le serveur.
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)

    message: Mapped[Message | None] = relationship(back_populates="piece_jointe")
