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
    Sequence,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.comptes.models import Entreprise

# Numérote les références lisibles. Des trous sont possibles, contrairement aux factures.
SEQUENCE_REFERENCE = Sequence("demande_reference_seq", metadata=Base.metadata)


class Statut(StrEnum):
    NOUVELLE = "NOUVELLE"
    EN_QUALIFICATION = "EN_QUALIFICATION"
    DEVIS_ENVOYE = "DEVIS_ENVOYE"
    DEVIS_REFUSE = "DEVIS_REFUSE"
    ACCEPTEE = "ACCEPTEE"
    AFFECTEE = "AFFECTEE"
    EN_COURS = "EN_COURS"
    PREUVES_ENVOYEES = "PREUVES_ENVOYEES"
    VALIDEE = "VALIDEE"
    FACTUREE = "FACTUREE"
    CLOTUREE = "CLOTUREE"
    EN_LITIGE = "EN_LITIGE"
    ANNULEE = "ANNULEE"


class Urgence(StrEnum):
    NORMALE = "normale"
    URGENTE = "urgente"
    CRITIQUE = "critique"


class Demande(Base):
    __tablename__ = "demande"
    __table_args__ = (
        UniqueConstraint("cree_par", "cle_envoi"),
        Index("ix_demande_statut_cree_le", "statut", "cree_le"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reference: Mapped[str] = mapped_column(String(20), unique=True)
    entreprise_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("entreprise.id"), index=True)
    cree_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    # Choisie par le téléphone : un renvoi après coupure ne crée pas de doublon.
    cle_envoi: Mapped[uuid.UUID]
    categorie: Mapped[str] = mapped_column(String(30))
    urgence: Mapped[Urgence] = mapped_column(colonne_enum(Urgence, "urgence"))
    description: Mapped[str] = mapped_column(Text)
    # Ne se modifie que par etats.changer_statut().
    statut: Mapped[Statut] = mapped_column(colonne_enum(Statut, "statut"), default=Statut.NOUVELLE)
    commune: Mapped[str] = mapped_column(String(30))
    latitude: Mapped[float | None]
    longitude: Mapped[float | None]
    # Lieu des travaux et personne sur place : donnés au réparateur affecté seulement.
    adresse: Mapped[str | None] = mapped_column(String(300))
    contact_nom: Mapped[str | None] = mapped_column(String(120))
    contact_telephone: Mapped[str | None] = mapped_column(String(20))
    operateur_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)

    # Pas de jointure automatique : elle empêcherait de verrouiller la ligne.
    entreprise: Mapped[Entreprise] = relationship(lazy="selectin")

    @property
    def entreprise_nom(self) -> str:
        return self.entreprise.nom

    @property
    def localisee(self) -> bool:
        """On sait où aller (position ou adresse) et qui demander."""
        position = self.latitude is not None and self.longitude is not None
        return bool((position or self.adresse) and self.contact_nom and self.contact_telephone)


class Initiative(StrEnum):
    CLIENT = "client"
    BARACHAP = "barachap"
    # Abandon décidé à l'arbitrage d'un litige (T19).
    LITIGE = "litige"


class Annulation(Base):
    """Ce que le client doit encore après une annulation (RG14)."""

    __tablename__ = "annulation"
    __table_args__ = (
        CheckConstraint(
            "montant_retenu >= 0 AND montant_retenu <= retenue_max", name="montant_borne"
        ),
    )

    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), primary_key=True)
    initiative: Mapped[Initiative] = mapped_column(colonne_enum(Initiative, "initiative"))
    montant_retenu: Mapped[int]
    # Fixé à l'annulation : un administrateur ajuste le montant sans le dépasser.
    retenue_max: Mapped[int]
    ajustement_motif: Mapped[str | None] = mapped_column(String(500))
    decidee_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    decidee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)


class JournalStatut(Base):
    """Historique des statuts. La base interdit de le modifier ou de le supprimer."""

    __tablename__ = "journal_statut"

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    ancien_statut: Mapped[Statut | None] = mapped_column(colonne_enum(Statut, "ancien_statut"))
    nouveau_statut: Mapped[Statut] = mapped_column(colonne_enum(Statut, "nouveau_statut"))
    # Vide pour une action sans personne derrière (tâche planifiée).
    auteur_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    motif: Mapped[str | None] = mapped_column(String(500))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
