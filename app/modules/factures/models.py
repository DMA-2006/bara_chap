import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant


class StatutFacture(StrEnum):
    EMISE = "emise"
    PAYEE = "payee"
    EN_RETARD = "en_retard"


class Facture(Base):
    """Document remis au client. La base interdit de le modifier ou de le supprimer.

    Seule la date de paiement change. Le client et les lignes sont copiés à l'émission :
    une entreprise qui change de nom ne réécrit pas ses anciennes factures.
    """

    __tablename__ = "facture"
    __table_args__ = (
        CheckConstraint("montant > 0", name="montant_positif"),
        UniqueConstraint("annee", "rang"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    annee: Mapped[int]
    rang: Mapped[int]
    numero: Mapped[str] = mapped_column(String(20), unique=True)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), unique=True)
    montant: Mapped[int]
    client_nom: Mapped[str] = mapped_column(String(160))
    client_adresse: Mapped[str] = mapped_column(String(300))
    client_contact: Mapped[str] = mapped_column(String(200))
    # [{"libelle": ..., "montant": ...}] : un devis accepté par ligne.
    lignes: Mapped[list[dict]] = mapped_column(JSONB)
    emise_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    emise_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    echeance_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    payee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    @property
    def statut(self) -> StatutFacture:
        """Se lit dans les dates : « en retard » dès l'échéance, sans tâche planifiée."""
        if self.payee_le:
            return StatutFacture.PAYEE
        if self.echeance_le < maintenant():
            return StatutFacture.EN_RETARD
        return StatutFacture.EMISE


class RelanceFacture(Base):
    """Rappel envoyé par SMS pour une facture impayée (RG11). Chaque rang, une seule fois."""

    __tablename__ = "relance_facture"
    __table_args__ = (UniqueConstraint("facture_id", "rang"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    facture_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("facture.id"))
    # 1 : première relance, 2 : seconde.
    rang: Mapped[int]
    telephone: Mapped[str] = mapped_column(String(14))
    message: Mapped[str] = mapped_column(String(320))
    # Ce qui restait à payer au moment de la relance.
    montant: Mapped[int]
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    # Vide tant que l'envoi n'est pas confirmé.
    envoyee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class CompteurFacture(Base):
    """Dernier rang attribué par année. Contrairement à une séquence, il ne saute rien."""

    __tablename__ = "compteur_facture"

    annee: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    dernier: Mapped[int]
