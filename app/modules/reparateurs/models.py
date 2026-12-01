import uuid
from datetime import date
from enum import StrEnum

from sqlalchemy import CheckConstraint, ForeignKey, String
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.types import colonne_enum
from app.modules.comptes.models import Utilisateur


class StatutReparateur(StrEnum):
    EN_ATTENTE = "en_attente"
    VALIDE = "valide"
    SUSPENDU = "suspendu"


class Reparateur(Base):
    __tablename__ = "reparateur"
    __table_args__ = (
        # La base refuse un réparateur « validé » sans contrat ni identité vérifiée.
        CheckConstraint(
            "statut <> 'valide' OR "
            "(contrat_signe_le IS NOT NULL AND identite_verifiee_le IS NOT NULL)",
            name="validation_complete",
        ),
        CheckConstraint("cardinality(metiers) > 0", name="au_moins_un_metier"),
        CheckConstraint("cardinality(communes) > 0", name="au_moins_une_commune"),
    )

    utilisateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("utilisateur.id"), primary_key=True
    )
    metiers: Mapped[list[str]] = mapped_column(ARRAY(String(30)))
    communes: Mapped[list[str]] = mapped_column(ARRAY(String(30)))
    numero_paiement: Mapped[str] = mapped_column(String(14))
    statut: Mapped[StatutReparateur] = mapped_column(
        colonne_enum(StatutReparateur, "statut"), default=StatutReparateur.EN_ATTENTE
    )
    # Notation interne (version 2) : jamais montrée au réparateur.
    score_interne: Mapped[int | None]
    contrat_signe_le: Mapped[date | None]
    identite_verifiee_le: Mapped[date | None]
    # Clés de stockage. La photo sera montrée au client, la pièce d'identité jamais.
    photo_cle: Mapped[str | None] = mapped_column(String(200))
    piece_identite_cle: Mapped[str | None] = mapped_column(String(200))

    utilisateur: Mapped[Utilisateur] = relationship(lazy="joined")

    @property
    def id(self) -> uuid.UUID:
        return self.utilisateur_id

    @property
    def nom(self) -> str:
        return self.utilisateur.nom

    @property
    def telephone(self) -> str:
        return self.utilisateur.telephone

    @property
    def actif(self) -> bool:
        return self.utilisateur.actif

    @property
    def en_regle(self) -> bool:
        """Peut recevoir une mission : validé (donc sous contrat) et compte actif."""
        return self.statut == StatutReparateur.VALIDE and self.actif

    @property
    def a_une_photo(self) -> bool:
        return self.photo_cle is not None

    @property
    def a_une_piece_identite(self) -> bool:
        return self.piece_identite_cle is not None
