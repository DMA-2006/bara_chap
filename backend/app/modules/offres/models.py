import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Table,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.demandes.models import Demande
from app.modules.echanges.models import PieceJointe
from app.modules.reparateurs.models import Reparateur


class StatutOffre(StrEnum):
    # Consulté, pas encore de prix.
    SOLLICITEE = "sollicitee"
    PROPOSEE = "proposee"
    # Le réparateur renonce.
    DECLINEE = "declinee"
    # Offre sur laquelle repose le devis envoyé au client.
    RETENUE = "retenue"
    # Écartée par BARA'CHAP.
    REFUSEE = "refusee"


class TypeOffre(StrEnum):
    # Réponse à une consultation de BARA'CHAP.
    INITIAL = "initial"
    # Travail en plus, signalé par le réparateur pendant l'intervention (RG5).
    COMPLEMENTAIRE = "complementaire"


# Le réparateur est encore concerné par la demande.
STATUTS_ACTIFS = (StatutOffre.SOLLICITEE, StatutOffre.PROPOSEE, StatutOffre.RETENUE)

# Fichiers que BARA'CHAP a choisi de montrer à un réparateur consulté.
offre_piece = Table(
    "offre_piece",
    Base.metadata,
    Column("offre_id", ForeignKey("offre_reparateur.id"), primary_key=True),
    Column("piece_id", ForeignKey("piece_jointe.id"), primary_key=True, index=True),
)


class Offre(Base):
    """Prix d'un réparateur consulté. Jamais montré au client (RG7)."""

    __tablename__ = "offre_reparateur"
    __table_args__ = (
        CheckConstraint(
            "statut NOT IN ('proposee', 'retenue') OR (prix_main_oeuvre IS NOT NULL "
            "AND prix_materiaux IS NOT NULL "
            "AND (delai_heures IS NOT NULL OR type = 'complementaire'))",
            name="prix_renseignes",
        ),
        # Un complément peut n'être que des matériaux.
        CheckConstraint(
            "prix_main_oeuvre > 0 OR (type = 'complementaire' AND prix_main_oeuvre = 0 "
            "AND prix_materiaux > 0)",
            name="main_oeuvre_positive",
        ),
        CheckConstraint("prix_materiaux >= 0", name="materiaux_positifs"),
        # Une consultation par réparateur ; un seul réparateur retenu ; un complément
        # à la fois en attente de devis.
        Index(
            "uq_offre_consultation",
            "demande_id",
            "reparateur_id",
            unique=True,
            postgresql_where=text("type = 'initial'"),
        ),
        Index(
            "uq_offre_initiale_retenue",
            "demande_id",
            unique=True,
            postgresql_where=text("statut = 'retenue' AND type = 'initial'"),
        ),
        Index(
            "uq_offre_complement_en_attente",
            "demande_id",
            unique=True,
            postgresql_where=text("statut = 'proposee' AND type = 'complementaire'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    type: Mapped[TypeOffre] = mapped_column(
        colonne_enum(TypeOffre, "type"),
        default=TypeOffre.INITIAL,
        server_default=TypeOffre.INITIAL.value,
    )
    # Consultation : rédigée par BARA'CHAP, sans coordonnées ni prix.
    # Complément : ce que le réparateur a constaté.
    description: Mapped[str] = mapped_column(Text)
    prix_main_oeuvre: Mapped[int | None]
    prix_materiaux: Mapped[int | None]
    delai_heures: Mapped[int | None]
    statut: Mapped[StatutOffre] = mapped_column(
        colonne_enum(StatutOffre, "statut"), default=StatutOffre.SOLLICITEE
    )
    sollicitee_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    sollicitee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    repondu_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    demande: Mapped[Demande] = relationship(lazy="selectin")
    reparateur: Mapped[Reparateur] = relationship(lazy="selectin")
    pieces: Mapped[list[PieceJointe]] = relationship(secondary=offre_piece, lazy="selectin")

    @property
    def reparateur_nom(self) -> str:
        return self.reparateur.nom

    @property
    def cout_total(self) -> int | None:
        if self.prix_main_oeuvre is None or self.prix_materiaux is None:
            return None
        return self.prix_main_oeuvre + self.prix_materiaux
