import re
from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
# Schéma, domaine et port : exactement ce que le navigateur envoie dans « Origin ».
_ORIGINE = re.compile(r"https?://[^/\s*?#]+")


class Settings(BaseSettings):
    """Configuration technique, lue dans l'environnement puis dans le fichier .env."""

    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # « prod » par défaut : un oubli de configuration ne doit pas exposer la documentation.
    environment: Literal["dev", "test", "prod"] = "prod"
    database_url: str
    # En production, l'application se connecte avec un rôle limité (database_url) et les
    # migrations avec le propriétaire des tables.
    database_url_migrations: str | None = None
    test_database_url: str | None = None

    # Sert à protéger les codes SMS stockés en base. À garder hors du dépôt.
    secret_key: SecretStr = Field(min_length=32)

    # Sites web autorisés à appeler l'API depuis un navigateur, séparés par des virgules.
    cors_origines: str = ""

    otp_duree_minutes: int = 5
    otp_max_essais: int = 5
    otp_delai_renvoi_secondes: int = 60
    otp_max_par_heure: int = 5
    otp_max_par_jour: int = 10
    # Large : en réseau mobile, beaucoup d'abonnés partagent la même adresse.
    otp_max_par_ip_par_heure: int = 30
    inscription_duree_minutes: int = 15
    session_duree_jours: int = 30

    # Photos, notes vocales et pièces d'identité. À sauvegarder avec la base.
    dossier_stockage: Path = BASE_DIR / "var" / "fichiers"
    taille_max_requete: int = 6 * 1024 * 1024
    taille_max_photo_recue: int = 5 * 1024 * 1024
    taille_max_vocal: int = 2 * 1024 * 1024
    max_fichiers_par_demande: int = 10

    @property
    def origines_autorisees(self) -> list[str]:
        return [o.strip() for o in self.cors_origines.split(",") if o.strip()]

    @model_validator(mode="after")
    def _verifier_les_origines(self) -> Self:
        for origine in self.origines_autorisees:
            if not _ORIGINE.fullmatch(origine):
                raise ValueError(
                    f"CORS_ORIGINES : « {origine} » doit s'écrire comme https://exemple.ci, "
                    "sans chemin ni « * »"
                )
            if self.environment == "prod" and not origine.startswith("https://"):
                raise ValueError(f"CORS_ORIGINES : « {origine} » doit être en https en production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
