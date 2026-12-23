import os
import re
import uuid
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import date
from itertools import count
from pathlib import Path

# Avant d'importer l'application : tous les tests viennent de la même « adresse » et en
# envoient des centaines par minute. Les limites elles-mêmes sont dans test_barrieres.py.
os.environ["LIMITE_REQUETES_PAR_MINUTE"] = "1000000"
os.environ["LIMITE_CONNEXION_PAR_MINUTE"] = "1000000"
# Aucun vrai serveur d'e-mail, même si .env en désigne un : une tâche planifiée lancée par un
# test écrit dans le journal au lieu d'envoyer.
os.environ["SMTP_HOTE"] = ""

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import URL, Engine, create_engine, make_url, text
from sqlalchemy.orm import Session

from app.core.config import BASE_DIR, get_settings
from app.core.database import get_db
from app.core.stockage import StockageChiffre, StockageLocal, get_stockage
from app.main import app
from app.modules.auth.courriel import get_envoi_courriel
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes.models import Role, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.comptes.service import ajouter_entreprise
from app.modules.reparateurs.models import Reparateur, StatutReparateur
from tests.prix import DossierPrix
from tests.terrain import DossierTerrain


@dataclass
class Compte:
    utilisateur: Utilisateur
    headers: dict[str, str]


def _create_database_if_missing(url: URL) -> None:
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as connection:
            exists = connection.scalar(
                text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}
            )
            if not exists:
                name = admin.dialect.identifier_preparer.quote(url.database)
                connection.execute(text(f"CREATE DATABASE {name}"))
    finally:
        admin.dispose()


@pytest.fixture(scope="session")
def database_url() -> str:
    url = get_settings().test_database_url
    if not url:
        pytest.exit("TEST_DATABASE_URL manque dans .env", returncode=1)
    # Garde-fou : les tests annulent les migrations, jamais sur une autre base.
    if not (make_url(url).database or "").endswith("_test"):
        pytest.exit("Le nom de la base de test doit se terminer par _test", returncode=1)
    _create_database_if_missing(make_url(url))
    return url


@pytest.fixture(scope="session")
def alembic_config(database_url: str) -> Config:
    config = Config(BASE_DIR / "alembic.ini")
    config.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
    return config


@pytest.fixture(scope="session")
def engine(database_url: str, alembic_config: Config) -> Iterator[Engine]:
    command.upgrade(alembic_config, "head")
    engine = create_engine(database_url)
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(engine: Engine) -> Iterator[Session]:
    """Session annulée après chaque test, même si le code testé appelle commit()."""
    with engine.connect() as connection:
        transaction = connection.begin()
        with Session(
            bind=connection,
            join_transaction_mode="create_savepoint",
            expire_on_commit=False,
        ) as session:
            yield session
        transaction.rollback()


@pytest.fixture
def stockage(tmp_path: Path) -> StockageChiffre:
    # Chiffré comme en vrai.
    dossier = StockageLocal(tmp_path / "fichiers")
    return StockageChiffre(dossier, get_settings().octets_de_chiffrement)


class CourrielMemoire:
    """Remplace l'envoi d'e-mails : les messages restent en mémoire."""

    def __init__(self) -> None:
        # (destinataire, texte)
        self.messages: list[tuple[str, str]] = []
        self.sujets: list[str] = []

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        self.messages.append((destinataire, texte))
        self.sujets.append(sujet)

    def dernier_code(self) -> str:
        return re.search(r"\b\d{6}\b", self.messages[-1][1]).group()


@pytest.fixture
def boite_aux_lettres() -> CourrielMemoire:
    return CourrielMemoire()


@pytest.fixture
def client(
    db_session: Session, stockage: StockageChiffre, boite_aux_lettres: CourrielMemoire
) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db_session
    # Les fichiers des tests vont dans un dossier temporaire.
    app.dependency_overrides[get_stockage] = lambda: stockage
    # Jamais de vrai e-mail depuis les tests, même si .env désigne un vrai serveur.
    app.dependency_overrides[get_envoi_courriel] = lambda: boite_aux_lettres
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def courriel(client: TestClient, boite_aux_lettres: CourrielMemoire) -> CourrielMemoire:
    return boite_aux_lettres


@pytest.fixture
def creer_compte(db_session: Session) -> Callable[..., Compte]:
    """Crée un compte déjà connecté, avec la fiche qui correspond à son rôle."""
    compteur = count(1)

    def creer(role: Role, nom: str | None = None) -> Compte:
        numero = next(compteur)
        utilisateur = Utilisateur(
            email=f"{role.value}{numero}@exemple.ci",
            telephone=f"+22507{numero:08d}",
            nom=nom or f"{role.value} {numero}",
            role=role,
        )
        db_session.add(utilisateur)
        db_session.flush()
        if role == Role.CLIENT:
            ajouter_entreprise(
                db_session,
                utilisateur,
                EntrepriseCreation(
                    nom=f"Boutique {numero}",
                    commune="cocody",
                    adresse="Rue des Jardins",
                    contact_facturation="compta@exemple.ci",
                ),
            )
        elif role == Role.REPARATEUR:
            db_session.add(
                Reparateur(
                    utilisateur=utilisateur,
                    metiers=["plomberie"],
                    communes=["cocody"],
                    numero_paiement=utilisateur.telephone,
                    score_interne=42,
                )
            )
        jeton = ouvrir_session(db_session, utilisateur.id)
        db_session.commit()
        return Compte(utilisateur, {"Authorization": f"Bearer {jeton}"})

    return creer


@pytest.fixture
def creer_reparateur_valide(
    creer_compte: Callable[..., Compte], db_session: Session
) -> Callable[..., Compte]:
    def creer() -> Compte:
        compte = creer_compte(Role.REPARATEUR)
        fiche = db_session.get(Reparateur, compte.utilisateur.id)
        fiche.contrat_signe_le = fiche.identite_verifiee_le = date(2026, 11, 1)
        fiche.statut = StatutReparateur.VALIDE
        db_session.commit()
        return compte

    return creer


@pytest.fixture
def dossier_prix(
    client, db_session, creer_compte, creer_reparateur_valide, creer_demande
) -> DossierPrix:
    return DossierPrix(client, db_session, creer_compte, creer_reparateur_valide, creer_demande)


@pytest.fixture
def terrain(
    client, db_session, creer_compte, creer_reparateur_valide, creer_demande
) -> DossierTerrain:
    return DossierTerrain(client, db_session, creer_compte, creer_reparateur_valide, creer_demande)


@pytest.fixture
def base_reelle(engine: Engine, alembic_config: Config) -> Iterator[Engine]:
    """Pour les tests à plusieurs connexions : les données sont vraiment enregistrées."""
    yield engine
    # Le journal ne se supprime pas : on repart d'une base neuve.
    engine.dispose()
    command.downgrade(alembic_config, "base")
    command.upgrade(alembic_config, "head")


@pytest.fixture
def creer_demande(client: TestClient) -> Callable[..., dict]:
    def creer(compte: Compte, **champs) -> dict:
        corps = {
            "cle_envoi": str(uuid.uuid4()),
            "categorie": "climatisation",
            "description": "La climatisation ne refroidit plus",
            **champs,
        }
        reponse = client.post("/api/v1/demandes", json=corps, headers=compte.headers)
        assert reponse.status_code == 201, reponse.text
        return reponse.json()

    return creer
