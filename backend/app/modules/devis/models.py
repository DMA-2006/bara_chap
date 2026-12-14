import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.devis import marge as calcul
from app.modules.offres.models import Offre


class TypeDevis(StrEnum):
    INITIAL = "initial"
    # Panne différente de ce qui était prévu (RG5).
    COMPLEMENTAIRE = "complementaire"


class StatutDevis(StrEnum):
    ENVOYE = "envoye"
    ACCEPTE = "accepte"
    REFUSE = "refuse"
    EXPIRE = "expire"
    # La demande a été annulée.
    ANNULE = "annule"
    # Retiré par BARA'CHAP avant la réponse du client, par exemple pour une erreur.
    RETIRE = "retire"


class Devis(Base):
    """Prix proposé au client. Jamais montré au réparateur (RG7)."""

    __tablename__ = "devis"
    __table_args__ = (
        CheckConstraint("prix_client > 0", name="prix_positif"),
        CheckConstraint("acompte >= 0 AND acompte <= prix_client", name="acompte_coherent"),
        CheckConstraint(
            "(derogation_motif IS NULL) = (derogation_par IS NULL)", name="derogation_complete"
        ),
        # Le client doit savoir ce qu'on lui demande de payer en plus.
        CheckConstraint("type = 'initial' OR objet IS NOT NULL", name="complement_explique"),
        # Un seul devis en attente de réponse, et un seul accord initial, par demande.
        Index(
            "uq_devis_en_attente",
            "demande_id",
            unique=True,
            postgresql_where=text("statut = 'envoye'"),
        ),
        Index(
            "uq_devis_initial_accepte",
            "demande_id",
            unique=True,
            postgresql_where=text("statut = 'accepte' AND type = 'initial'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    offre_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("offre_reparateur.id"), index=True)
    type: Mapped[TypeDevis] = mapped_column(
        colonne_enum(TypeDevis, "type"), default=TypeDevis.INITIAL
    )
    statut: Mapped[StatutDevis] = mapped_column(
        colonne_enum(StatutDevis, "statut"), default=StatutDevis.ENVOYE
    )
    # Texte lu par le client.
    objet: Mapped[str | None] = mapped_column(String(500))
    prix_client: Mapped[int]
    acompte: Mapped[int]
    # Copiés à l'envoi : le réparateur peut corriger son offre après un refus.
    cout_main_oeuvre: Mapped[int]
    cout_materiaux: Mapped[int]
    # Visite de diagnostic due à un autre réparateur que celui de l'offre.
    cout_visite: Mapped[int] = mapped_column(default=0, server_default="0")
    frais: Mapped[int]
    # Marge sous le minimum, autorisée par un administrateur (RG2).
    derogation_motif: Mapped[str | None] = mapped_column(String(500))
    derogation_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    cree_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    repondu_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refus_motif: Mapped[str | None] = mapped_column(String(500))
    retrait_motif: Mapped[str | None] = mapped_column(String(500))
    retire_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))

    offre: Mapped[Offre] = relationship(lazy="selectin")

    @property
    def echu(self) -> bool:
        return self.statut == StatutDevis.ENVOYE and self.expire_le <= maintenant()

    @property
    def statut_actuel(self) -> StatutDevis:
        """« expiré » dès l'échéance, même avant que la tâche d'expiration soit passée."""
        return StatutDevis.EXPIRE if self.echu else self.statut

    # La marge se calcule, elle ne s'enregistre pas.
    @property
    def marge(self) -> int:
        couts = self.cout_main_oeuvre + self.cout_materiaux + self.cout_visite
        return self.prix_client - couts - self.frais

    @property
    def taux_marge(self) -> int:
        return calcul.taux(self.marge, self.prix_client)

    @property
    def reparateur_id(self) -> uuid.UUID:
        return self.offre.reparateur_id

    @property
    def reparateur_nom(self) -> str:
        return self.offre.reparateur_nom
