import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.demandes.models import Demande, Statut
from app.modules.offres.models import Offre
from app.modules.reparateurs.models import Reparateur


class ModeValidation(StrEnum):
    CLIENT = "client"
    # Sans réponse du client dans le délai (RG9).
    AUTO = "auto"
    # Travail jugé acceptable par un administrateur à l'issue d'un litige (T18).
    ARBITRAGE = "arbitrage"


class EtatIntervention(StrEnum):
    AFFECTEE = "affectee"
    EN_COURS = "en_cours"
    PREUVES_ENVOYEES = "preuves_envoyees"
    VALIDEE = "validee"
    # En attente de la décision d'un administrateur.
    EN_LITIGE = "en_litige"
    # Le réparateur a été remplacé, ou la demande annulée.
    ANNULEE = "annulee"


class Intervention(Base):
    """L'exécution sur place. Son avancement se lit dans ses dates."""

    __tablename__ = "intervention"
    __table_args__ = (
        CheckConstraint("creneau_fin > creneau_debut", name="creneau_coherent"),
        CheckConstraint(
            "(validee_le IS NULL) = (mode_validation IS NULL)", name="validation_complete"
        ),
        CheckConstraint(
            "(derogation_motif IS NULL) = (derogation_par IS NULL)", name="derogation_complete"
        ),
        CheckConstraint("indemnite >= 0", name="indemnite_positive"),
        Index(
            "uq_intervention_active",
            "demande_id",
            unique=True,
            postgresql_where=text("annulee_le IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    offre_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("offre_reparateur.id"))
    # Ce que BARA'CHAP doit pour le travail prévu, copié à l'affectation : l'offre peut
    # être remise à zéro si le réparateur est consulté à nouveau.
    cout_main_oeuvre: Mapped[int]
    cout_materiaux: Mapped[int]
    # Seule somme due quand la mission est retirée (déplacement, travail partiel).
    indemnite: Mapped[int] = mapped_column(default=0, server_default="0")
    creneau_debut: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    creneau_fin: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    affectee_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    affectee_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    debut_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fin_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    validee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    mode_validation: Mapped[ModeValidation | None] = mapped_column(
        colonne_enum(ModeValidation, "mode_validation")
    )
    fin_garantie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Travaux repris après un litige : seules les photos « après » suivantes comptent.
    reprise_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    annulee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    annulation_motif: Mapped[str | None] = mapped_column(String(500))
    # Remplacement plus cher que prévu, autorisé par un administrateur.
    derogation_motif: Mapped[str | None] = mapped_column(String(500))
    derogation_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))

    demande: Mapped[Demande] = relationship(lazy="selectin")
    reparateur: Mapped[Reparateur] = relationship(lazy="selectin")
    offre: Mapped[Offre] = relationship(lazy="selectin")

    @property
    def cout_total(self) -> int:
        return self.cout_main_oeuvre + self.cout_materiaux

    @property
    def etat(self) -> EtatIntervention:
        if self.annulee_le:
            return EtatIntervention.ANNULEE
        if self.validee_le:
            return EtatIntervention.VALIDEE
        if self.demande.statut == Statut.EN_LITIGE:
            return EtatIntervention.EN_LITIGE
        if self.fin_le:
            return EtatIntervention.PREUVES_ENVOYEES
        if self.debut_le:
            return EtatIntervention.EN_COURS
        return EtatIntervention.AFFECTEE
