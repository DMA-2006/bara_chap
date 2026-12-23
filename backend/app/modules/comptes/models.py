import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String, true
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.horloge import maintenant
from app.core.types import colonne_enum


class Role(StrEnum):
    CLIENT = "client"
    REPARATEUR = "reparateur"
    OPERATEUR = "operateur"
    ADMIN = "admin"


class TypeClient(StrEnum):
    PARTICULIER = "particulier"
    ENTREPRISE = "entreprise"


class Utilisateur(Base):
    __tablename__ = "utilisateur"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # L'adresse e-mail identifie le compte : les codes de vérification y sont envoyés.
    email: Mapped[str] = mapped_column(String(254), unique=True)
    # Contact (appels, rappels). Déclaré par la personne, pas vérifié : plusieurs comptes
    # peuvent le partager.
    telephone: Mapped[str] = mapped_column(String(14))
    nom: Mapped[str] = mapped_column(String(120))
    role: Mapped[Role] = mapped_column(colonne_enum(Role, "role"))
    actif: Mapped[bool] = mapped_column(default=True, server_default=true())
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    # Empreinte scrypt (jamais le mot de passe). Vide pour un compte qui n'en a pas encore
    # choisi : il en définit un avec « mot de passe oublié ».
    mot_de_passe: Mapped[str | None] = mapped_column(String(200))
    # Mots de passe erronés à la suite ; au-delà du seuil, le compte est bloqué un moment.
    echecs_connexion: Mapped[int] = mapped_column(default=0, server_default="0")
    bloque_jusqu_au: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Particulier ou entreprise, choisi à l'inscription. Vide pour le personnel et les
    # comptes plus anciens.
    type_compte: Mapped[TypeClient | None] = mapped_column(colonne_enum(TypeClient, "type_compte"))
    photo_cle: Mapped[str | None] = mapped_column(String(200))
    # Code secret à 4 chiffres (empreinte scrypt), demandé pour les actions sensibles.
    code_secret: Mapped[str | None] = mapped_column(String(200))
    echecs_code_secret: Mapped[int] = mapped_column(default=0, server_default="0")
    code_secret_bloque_jusqu_au: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Entreprise(Base):
    __tablename__ = "entreprise"
    __table_args__ = (CheckConstraint("plafond_encours >= 0", name="plafond_positif"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    type_client: Mapped[TypeClient] = mapped_column(
        colonne_enum(TypeClient, "type_client"),
        default=TypeClient.ENTREPRISE,
        server_default=TypeClient.ENTREPRISE.value,
    )
    nom: Mapped[str] = mapped_column(String(160))
    commune: Mapped[str] = mapped_column(String(30))
    adresse: Mapped[str] = mapped_column(String(300))
    contact_facturation: Mapped[str] = mapped_column(String(200))
    plafond_encours: Mapped[int]
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)

    membres: Mapped[list["MembreEntreprise"]] = relationship(
        back_populates="entreprise", lazy="selectin"
    )


class MembreEntreprise(Base):
    __tablename__ = "membre_entreprise"

    utilisateur_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("utilisateur.id"), primary_key=True
    )
    entreprise_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("entreprise.id"), primary_key=True, index=True
    )
    fonction: Mapped[str | None] = mapped_column(String(80))

    utilisateur: Mapped[Utilisateur] = relationship(lazy="joined")
    entreprise: Mapped[Entreprise] = relationship(back_populates="membres")

    @property
    def nom(self) -> str:
        return self.utilisateur.nom

    @property
    def telephone(self) -> str:
        return self.utilisateur.telephone
