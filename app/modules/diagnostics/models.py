"""La visite payante avant le devis, pour les pannes floues (sections 13 et 14 du cahier).

La demande reste EN_QUALIFICATION : le diagnostic a son propre suivi. Le client le paie
avant la visite ; la somme compte dans ce qu'il doit s'il accepte ensuite le devis.
"""

import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.demandes.models import Demande
from app.modules.reparateurs.models import Reparateur


class StatutDiagnostic(StrEnum):
    # Attend la réponse du client.
    PROPOSE = "propose"
    # Le client est d'accord : attend son paiement, puis la programmation.
    ACCEPTE = "accepte"
    PLANIFIE = "planifie"
    REALISE = "realise"
    REFUSE = "refuse"
    # Abandonné avant la visite : ce qui a été versé se rembourse.
    ANNULE = "annule"


# La visite reste à faire : aucun devis ne s'envoie.
EN_ATTENTE = (StatutDiagnostic.PROPOSE, StatutDiagnostic.ACCEPTE, StatutDiagnostic.PLANIFIE)
# Une demande n'en a qu'un à la fois.
ACTIFS = (*EN_ATTENTE, StatutDiagnostic.REALISE)
# Le client doit le prix.
DUS = (StatutDiagnostic.ACCEPTE, StatutDiagnostic.PLANIFIE, StatutDiagnostic.REALISE)


class Diagnostic(Base):
    __tablename__ = "diagnostic"
    __table_args__ = (
        CheckConstraint(
            "part_reparateur > 0 AND part_reparateur < prix_client", name="montants_coherents"
        ),
        CheckConstraint(
            "statut NOT IN ('planifie', 'realise') OR (reparateur_id IS NOT NULL "
            "AND creneau_debut IS NOT NULL AND creneau_fin IS NOT NULL)",
            name="visite_programmee",
        ),
        CheckConstraint("(statut = 'realise') = (realise_le IS NOT NULL)", name="visite_datee"),
        Index(
            "uq_diagnostic_actif",
            "demande_id",
            unique=True,
            postgresql_where=text("statut IN ('propose', 'accepte', 'planifie', 'realise')"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    statut: Mapped[StatutDiagnostic] = mapped_column(
        colonne_enum(StatutDiagnostic, "statut"), default=StatutDiagnostic.PROPOSE
    )
    # Copiés à la proposition : changer les paramètres ne change pas un accord donné.
    prix_client: Mapped[int]
    # Jamais montré au client ; le réparateur ne voit pas prix_client (RG7).
    part_reparateur: Mapped[int]
    propose_par: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    propose_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    repondu_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    reparateur_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    creneau_debut: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    creneau_fin: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    planifie_par: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateur.id"))
    realise_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    annulation_motif: Mapped[str | None] = mapped_column(String(500))

    demande: Mapped[Demande] = relationship(lazy="selectin")
    reparateur: Mapped[Reparateur | None] = relationship(lazy="selectin")
