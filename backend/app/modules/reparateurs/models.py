import uuid
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    UniqueConstraint,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, foreign, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum
from app.modules.comptes.models import Utilisateur


class StatutReparateur(StrEnum):
    EN_ATTENTE = "en_attente"  # dossier pas encore envoyé
    A_EXAMINER = "a_examiner"
    REFUSE = "refuse"  # le candidat peut corriger et renvoyer
    VALIDE = "valide"
    SUSPENDU = "suspendu"


class MoyenMobile(StrEnum):
    """L'application où le réparateur reçoit ses gains (sous-ensemble des moyens de paiement)."""

    WAVE = "wave"
    ORANGE_MONEY = "orange_money"
    MTN_MONEY = "mtn_money"
    MOOV_MONEY = "moov_money"


class TypePreuve(StrEnum):
    """Ce qui montre que le candidat connaît son métier."""

    DIPLOME = "diplome"
    ATTESTATION = "attestation"
    REALISATION = "realisation"  # photo d'un travail déjà fait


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
        CheckConstraint("(latitude IS NULL) = (longitude IS NULL)", name="position_complete"),
    )

    utilisateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("utilisateur.id"), primary_key=True
    )
    metiers: Mapped[list[str]] = mapped_column(ARRAY(String(30)))
    communes: Mapped[list[str]] = mapped_column(ARRAY(String(30)))
    numero_paiement: Mapped[str] = mapped_column(String(14))
    # Vide : non précisé (l'équipe se fie au préfixe du numéro).
    moyen_paiement: Mapped[MoyenMobile | None] = mapped_column(
        colonne_enum(MoyenMobile, "moyen_mobile")
    )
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
    # Personne à appeler avant de valider. Lue par l'administrateur seulement.
    reference_nom: Mapped[str | None] = mapped_column(String(120))
    reference_telephone: Mapped[str | None] = mapped_column(String(14))
    # Vide si c'est l'administrateur qui a créé la fiche.
    inscrit_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    envoye_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    motif_refus: Mapped[str | None] = mapped_column(String(500))
    # Dernier geste du candidat, ou refus : sans suite, ses documents sont effacés.
    derniere_action_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Profil public (annuaire) : ce qu'il fait, quand il travaille, s'il prend du travail.
    description: Mapped[str | None] = mapped_column(String(600))
    # Liste de plages {"jour": "lun", "debut": "08:00", "fin": "18:00"}, validée par l'API.
    horaires: Mapped[list[dict]] = mapped_column(
        JSONB, default=list, server_default=text("'[]'::jsonb")
    )
    disponible: Mapped[bool] = mapped_column(default=True, server_default=true())
    # Position de base (atelier, domicile), donnée par le prestataire. Jamais publiée telle
    # quelle : l'annuaire l'arrondit (voir app/modules/geo).
    latitude: Mapped[float | None]
    longitude: Mapped[float | None]
    position_precision_m: Mapped[int | None]
    position_maj_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    preuves: Mapped[list["PreuveMetier"]] = relationship(
        order_by="PreuveMetier.cree_le", cascade="all, delete-orphan"
    )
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


class PreuveMetier(Base):
    __tablename__ = "preuve_metier"
    __table_args__ = (UniqueConstraint("reparateur_id", "cle_envoi"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    # Fournie par le téléphone : un envoi répété ne crée pas de doublon.
    cle_envoi: Mapped[uuid.UUID]
    type: Mapped[TypePreuve] = mapped_column(colonne_enum(TypePreuve, "type"))
    fichier_cle: Mapped[str] = mapped_column(String(200))
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)


class ObjetConsulte(StrEnum):
    DOSSIER = "dossier"
    PIECE_IDENTITE = "piece_identite"
    PREUVE = "preuve"


class ConsultationDonnees(Base):
    """Qui a ouvert les données sensibles d'un réparateur. La base interdit d'y toucher."""

    __tablename__ = "consultation_donnees"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    auteur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateur.id"))
    reparateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reparateur.utilisateur_id"), index=True
    )
    objet: Mapped[ObjetConsulte] = mapped_column(colonne_enum(ObjetConsulte, "objet"))
    # Sans clé étrangère : la trace reste quand la preuve est effacée.
    preuve_id: Mapped[uuid.UUID | None]
    cree_le: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=maintenant, index=True
    )

    auteur: Mapped[Utilisateur] = relationship(lazy="joined")
    # Le compte du réparateur consulté (reparateur.utilisateur_id = utilisateur.id).
    consulte: Mapped[Utilisateur] = relationship(
        primaryjoin=lambda: Utilisateur.id == foreign(ConsultationDonnees.reparateur_id),
        lazy="joined",
        viewonly=True,
    )

    @property
    def auteur_nom(self) -> str:
        return self.auteur.nom

    @property
    def reparateur_nom(self) -> str:
        return self.consulte.nom
