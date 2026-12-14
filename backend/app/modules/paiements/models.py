import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum


class Sens(StrEnum):
    # Du point de vue de BARA'CHAP.
    ENTRANT = "entrant"
    SORTANT = "sortant"


class Objet(StrEnum):
    # Reçus du client : avant la facture, puis après.
    ACOMPTE = "acompte"
    SOLDE = "solde"
    # Versés au réparateur.
    MATERIAUX = "materiaux"
    MAIN_OEUVRE = "main_oeuvre"
    # Rendu au client.
    REMBOURSEMENT = "remboursement"


OBJETS_DU_CLIENT = (Objet.ACOMPTE, Objet.SOLDE)
OBJETS_AU_REPARATEUR = (Objet.MATERIAUX, Objet.MAIN_OEUVRE)


class Moyen(StrEnum):
    WAVE = "wave"
    ORANGE_MONEY = "orange_money"
    MTN_MONEY = "mtn_money"
    MOOV_MONEY = "moov_money"
    ESPECES = "especes"
    VIREMENT = "virement"
    CHEQUE = "cheque"


class StatutPaiement(StrEnum):
    CONFIRME = "confirme"
    # Saisie erronée, corrigée par un administrateur. La ligne reste.
    ANNULE = "annule"


class Paiement(Base):
    """Tout mouvement d'argent, saisi à la main."""

    __tablename__ = "paiement"
    __table_args__ = (
        CheckConstraint("montant > 0", name="montant_positif"),
        CheckConstraint("frais >= 0", name="frais_positifs"),
        CheckConstraint(
            "(sens = 'entrant') = (objet IN ('acompte', 'solde'))", name="sens_coherent"
        ),
        CheckConstraint(
            "(reparateur_id IS NOT NULL) = (objet IN ('materiaux', 'main_oeuvre'))",
            name="beneficiaire_coherent",
        ),
        # Pas de matériaux payés sans le reçu (RG10).
        CheckConstraint(
            "(justificatif_id IS NOT NULL) = (objet = 'materiaux')", name="justificatif_coherent"
        ),
        CheckConstraint(
            "(statut = 'annule') = (annule_le IS NOT NULL AND annule_par IS NOT NULL "
            "AND annulation_motif IS NOT NULL)",
            name="annulation_complete",
        ),
        # Un même paiement ne se saisit pas deux fois. Annulé, il libère sa référence.
        Index(
            "uq_paiement_reference_confirmee",
            "reference_externe",
            unique=True,
            postgresql_where=text("statut = 'confirme'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    sens: Mapped[Sens] = mapped_column(colonne_enum(Sens, "sens"))
    objet: Mapped[Objet] = mapped_column(colonne_enum(Objet, "objet"))
    montant: Mapped[int]
    # Frais réellement prélevés par le moyen de paiement.
    frais: Mapped[int] = mapped_column(default=0)
    moyen: Mapped[Moyen] = mapped_column(colonne_enum(Moyen, "moyen"))
    # Numéro de transaction ou de reçu.
    reference_externe: Mapped[str] = mapped_column(String(80))
    statut: Mapped[StatutPaiement] = mapped_column(
        colonne_enum(StatutPaiement, "statut"), default=StatutPaiement.CONFIRME
    )
    reparateur_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    justificatif_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("piece_jointe.id"))
    enregistre_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    annule_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    annule_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    annulation_motif: Mapped[str | None] = mapped_column(String(500))


class Retenue(Base):
    """Ce qu'un réparateur doit à BARA'CHAP, à prélever sur ses prochains paiements (RG13)."""

    __tablename__ = "retenue"
    __table_args__ = (
        CheckConstraint("montant > 0", name="montant_positif"),
        CheckConstraint(
            "(annulee_le IS NULL) = (annulation_motif IS NULL)", name="annulation_complete"
        ),
        UniqueConstraint("cree_par", "cle_envoi"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    # Le dossier à l'origine de la retenue.
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    montant: Mapped[int]
    # Lu par le réparateur.
    motif: Mapped[str] = mapped_column(String(500))
    cle_envoi: Mapped[uuid.UUID]
    cree_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    annulee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    annulation_motif: Mapped[str | None] = mapped_column(String(500))


class Imputation(Base):
    """Une part des retenues prélevée sur ce qui est dû au réparateur pour un dossier."""

    __tablename__ = "imputation_retenue"
    __table_args__ = (
        CheckConstraint("montant > 0", name="montant_positif"),
        UniqueConstraint("cree_par", "cle_envoi"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    montant: Mapped[int]
    cle_envoi: Mapped[uuid.UUID]
    cree_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    annulee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
