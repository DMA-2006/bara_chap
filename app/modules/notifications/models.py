import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Identity, Index, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum


class Evenement(StrEnum):
    """Ce qui attend quelqu'un d'autre que la personne qui vient d'agir."""

    # L'opérateur : prendre la demande en charge.
    NOUVELLE_DEMANDE = "nouvelle_demande"
    # Le client : accepter ou refuser un devis (initial ou complémentaire).
    DEVIS_ENVOYE = "devis_envoye"
    # Le réparateur : se rendre sur place.
    MISSION_AFFECTEE = "mission_affectee"
    # Le client : valider le travail avant la validation automatique.
    PREUVES_ENVOYEES = "preuves_envoyees"


class Issue(StrEnum):
    ENVOYEE = "envoyee"
    # Le dossier a avancé avant l'envoi : le message ne servirait plus à rien.
    SANS_OBJET = "sans_objet"
    # Aucun compte actif avec une adresse valable.
    SANS_DESTINATAIRE = "sans_destinataire"
    # Trop d'échecs d'envoi d'affilée.
    ABANDONNEE = "abandonnee"


class Notification(Base):
    """Un e-mail à envoyer, noté dans la même transaction que l'action qui le déclenche.

    Il part juste après la réponse ; s'il échoue, la tâche planifiée le reprend. Le message
    se rédige à l'envoi, à partir de l'état du dossier : aucune adresse ni montant ici.
    """

    __tablename__ = "notification"
    __table_args__ = (
        CheckConstraint("(traitee_le IS NULL) = (issue IS NULL)", name="issue_complete"),
        CheckConstraint("echecs >= 0 AND destinataires >= 0", name="compteurs_positifs"),
        Index(
            "ix_notification_a_traiter",
            "cree_le",
            postgresql_where=text("traitee_le IS NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(), primary_key=True)
    demande_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("demande.id"), index=True)
    evenement: Mapped[Evenement] = mapped_column(colonne_enum(Evenement, "evenement"))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    traitee_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    issue: Mapped[Issue | None] = mapped_column(colonne_enum(Issue, "issue"))
    destinataires: Mapped[int] = mapped_column(default=0, server_default="0")
    echecs: Mapped[int] = mapped_column(default=0, server_default="0")
