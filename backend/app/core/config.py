import base64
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
        # Une erreur de configuration ne doit pas afficher les secrets.
        hide_input_in_errors=True,
    )

    # « prod » par défaut : un oubli de configuration ne doit pas exposer la documentation.
    environment: Literal["dev", "test", "prod"] = "prod"
    database_url: str
    # En production, l'application se connecte avec un rôle limité (database_url) et les
    # migrations avec le propriétaire des tables.
    database_url_migrations: str | None = None
    test_database_url: str | None = None

    # Sert à protéger les codes de connexion stockés en base. À garder hors du dépôt.
    secret_key: SecretStr = Field(min_length=32)
    # Chiffre les documents des réparateurs. 32 octets en base64. Perdue, ils le sont aussi :
    # à garder ailleurs que les fichiers et leurs sauvegardes.
    cle_chiffrement: SecretStr

    # Sites web autorisés à appeler l'API depuis un navigateur, séparés par des virgules.
    cors_origines: str = ""

    # Noms de domaine sous lesquels l'API répond, séparés par des virgules. Vide : tous.
    hotes_autorises: str = ""
    # Requêtes par minute et par adresse. Larges : en réseau mobile, beaucoup d'abonnés
    # partagent la même adresse. La seconde limite ne vise que les routes de connexion.
    limite_requetes_par_minute: int = Field(default=600, ge=1)
    limite_connexion_par_minute: int = Field(default=60, ge=1)

    # Connexions à la base par processus : un socle, plus un débordement en cas de pointe.
    # Total = processus × (taille + débordement), à garder sous max_connections de PostgreSQL
    # (100 par défaut), tâches planifiées comprises.
    db_pool_taille: int = Field(default=8, ge=1)
    db_pool_debordement: int = Field(default=8, ge=0)
    # Au-delà, PostgreSQL interrompt la requête : aucune ne monopolise le serveur.
    db_delai_requete_ms: int = Field(default=30_000, ge=100)

    # Envoi des codes de connexion par e-mail (SMTP). Sans serveur, les codes s'affichent dans
    # les journaux en développement, et sont refusés en production.
    smtp_hote: str = ""
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_utilisateur: str = ""
    smtp_mot_de_passe: SecretStr = SecretStr("")
    # starttls (port 587), ssl (port 465) ou aucune (serveur local de test seulement).
    smtp_securite: Literal["starttls", "ssl", "aucune"] = "starttls"
    smtp_delai_secondes: int = Field(default=10, ge=1)
    courriel_expediteur: str = "BARA'CHAP <direction@barachap.com>"
    # Où joindre l'équipe, affiché dans le bloc « Besoin d'aide ? » des e-mails. Vide : pas de bloc.
    contact_aide: str = Field(default="", max_length=200)

    otp_duree_minutes: int = 5
    otp_max_essais: int = 5
    otp_delai_renvoi_secondes: int = 60
    otp_max_par_heure: int = 5
    otp_max_par_jour: int = 10
    # Large : en réseau mobile, beaucoup d'abonnés partagent la même adresse.
    otp_max_par_ip_par_heure: int = 30
    inscription_duree_minutes: int = 15
    connexion_max_echecs: int = 5
    connexion_blocage_minutes: int = 15
    # Code secret à 4 chiffres : erreurs à la suite, puis blocage des actions sensibles.
    code_secret_max_echecs: int = 5
    code_secret_blocage_minutes: int = 15
    # Session glissante : chaque visite repousse la fin à « maintenant + session_duree_jours »
    # (au plus une fois par jour), sans dépasser session_duree_max_jours après la connexion.
    session_duree_jours: int = 30
    session_duree_max_jours: int = Field(default=180, ge=1)
    # Pour choisir un premier mot de passe (compte ouvert avec Google) : connexion de moins de
    # tant de minutes, faute d'ancien mot de passe à vérifier.
    session_recente_minutes: int = Field(default=10, ge=1, le=60)

    # « Continuer avec Google » : identifiant client OAuth (type « Application Web »), de la
    # forme 123-abc.apps.googleusercontent.com. Vide : la connexion Google est désactivée.
    google_client_id: str = ""

    # Serveur d'itinéraires OSRM (carte de la Côte d'Ivoire), ex. http://osrm:5000. Vide : un
    # trait direct et une estimation, marqués « approximatif ».
    osrm_url: str = ""

    # Photos, notes vocales et pièces d'identité. À sauvegarder avec la base.
    dossier_stockage: Path = BASE_DIR / "var" / "fichiers"
    taille_max_requete: int = 6 * 1024 * 1024
    taille_max_photo_recue: int = 5 * 1024 * 1024
    taille_max_vocal: int = 2 * 1024 * 1024
    # Documents PDF envoyés dans un fil de messages (devis, facture, plan…).
    taille_max_document: int = 5 * 1024 * 1024
    # Les photos d'un fil de messages se regardent en grand : on les garde plus nettes.
    photo_message_dimension_max: int = Field(default=2560, ge=800, le=4096)
    photo_message_octets_max: int = Field(default=1_500_000, ge=200_000, le=4_000_000)
    max_fichiers_par_demande: int = 10

    @property
    def octets_de_chiffrement(self) -> bytes:
        return base64.urlsafe_b64decode(self.cle_chiffrement.get_secret_value())

    @model_validator(mode="after")
    def _verifier_la_cle_de_chiffrement(self) -> Self:
        try:
            longueur = len(self.octets_de_chiffrement)
        except ValueError:
            longueur = 0
        if longueur != 32:
            # Sans la valeur : le message finit dans les journaux.
            raise ValueError("CLE_CHIFFREMENT : 32 octets en base64 attendus (voir .env.example)")
        return self

    @model_validator(mode="after")
    def _verifier_le_chiffrement_du_courriel(self) -> Self:
        if self.environment == "prod" and self.smtp_hote and self.smtp_securite == "aucune":
            raise ValueError("SMTP_SECURITE : « aucune » est refusé en production (codes en clair)")
        return self

    @model_validator(mode="after")
    def _verifier_ladresse_osrm(self) -> Self:
        if self.osrm_url and not re.fullmatch(r"https?://[^\s]+", self.osrm_url):
            raise ValueError("OSRM_URL : une adresse http:// ou https:// attendue")
        return self

    @model_validator(mode="after")
    def _verifier_lidentifiant_google(self) -> Self:
        if self.google_client_id and not self.google_client_id.endswith(
            ".apps.googleusercontent.com"
        ):
            raise ValueError("GOOGLE_CLIENT_ID : doit finir par .apps.googleusercontent.com")
        return self

    @property
    def origines_autorisees(self) -> list[str]:
        return [o.strip() for o in self.cors_origines.split(",") if o.strip()]

    @property
    def hotes(self) -> list[str]:
        return [h.strip() for h in self.hotes_autorises.split(",") if h.strip()]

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
