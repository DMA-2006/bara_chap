"""Les barrières générales : débit, hôtes, en-têtes, journal, délais sur la base."""

import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.exc import TimeoutError as PoolSature

from app.core.config import get_settings
from app.core.database import get_db, get_engine
from app.core.debit import Reserve
from app.main import create_app


class Horloge:
    def __init__(self) -> None:
        self.instant = 1000.0

    def __call__(self) -> float:
        return self.instant


# Le compteur


def test_une_rafale_puis_un_debit_regulier() -> None:
    horloge = Horloge()
    reserve = Reserve(par_minute=3, horloge=horloge)

    assert [reserve.prendre("a") for _ in range(4)] == [0, 0, 0, 20]
    horloge.instant += 19
    assert reserve.prendre("a") == 1
    horloge.instant += 1
    assert reserve.prendre("a") == 0


def test_chaque_visiteur_a_son_compte() -> None:
    reserve = Reserve(par_minute=1, horloge=Horloge())

    assert (reserve.prendre("a"), reserve.prendre("b")) == (0, 0)
    assert reserve.prendre("a") > 0


def test_la_memoire_reste_bornee() -> None:
    reserve = Reserve(par_minute=1, horloge=Horloge(), visiteurs_max=2)

    for visiteur in "abc":
        reserve.prendre(visiteur)

    assert list(reserve._seaux) == ["b", "c"]


# Dans l'application


@pytest.fixture
def application(monkeypatch):
    def creer(**variables: str) -> TestClient:
        for nom, valeur in variables.items():
            monkeypatch.setenv(nom, valeur)
        get_settings.cache_clear()
        return TestClient(create_app())

    yield creer
    get_settings.cache_clear()


def test_trop_de_requetes(application) -> None:
    client = application(LIMITE_REQUETES_PAR_MINUTE="2")

    statuts = [client.get("/api/v1/moi").status_code for _ in range(3)]

    assert statuts == [401, 401, 429]
    reponse = client.get("/api/v1/moi")
    assert reponse.json()["code"] == "trop_de_requetes"
    assert int(reponse.headers["Retry-After"]) >= 1
    # Le refus porte les mêmes protections qu'une réponse ordinaire.
    assert reponse.headers["X-Content-Type-Options"] == "nosniff"


def test_la_connexion_est_limitee_plus_strictement(application) -> None:
    client = application(LIMITE_CONNEXION_PAR_MINUTE="1", LIMITE_REQUETES_PAR_MINUTE="100")

    assert client.post("/api/v1/auth/code", json={}).status_code == 422
    assert client.post("/api/v1/auth/code", json={}).status_code == 429
    assert client.get("/api/v1/moi").status_code == 401


def test_la_sante_nest_jamais_limitee(application) -> None:
    client = application(LIMITE_REQUETES_PAR_MINUTE="1")
    client.get("/api/v1/moi")

    # La base n'est pas le sujet : seul compte le fait de ne pas être refusé.
    statuts = {client.get("/api/v1/health").status_code for _ in range(3)}

    assert 429 not in statuts


def test_un_nom_dhote_inconnu_est_refuse(application) -> None:
    client = application(HOTES_AUTORISES="api.exemple.ci, testserver")

    assert client.get("/api/v1/moi").status_code == 401
    reponse = client.get("/api/v1/moi", headers={"Host": "pirate.example"})
    assert reponse.status_code == 400


def test_en_tetes_dune_reponse(application) -> None:
    client = application(ENVIRONMENT="dev")

    reponse = client.get("/api/v1/moi")

    assert reponse.headers["Content-Security-Policy"].startswith("default-src 'none'")
    assert "geolocation=()" in reponse.headers["Permissions-Policy"]
    assert "Strict-Transport-Security" not in reponse.headers
    # La documentation doit pouvoir charger ses scripts.
    assert "Content-Security-Policy" not in client.get("/docs").headers


def test_hsts_quand_la_requete_arrive_en_https(application) -> None:
    client = application()
    client.base_url = client.base_url.copy_with(scheme="https")

    reponse = client.get("/api/v1/moi")

    assert reponse.headers["Strict-Transport-Security"] == "max-age=31536000"


def test_les_refus_sont_notes_sans_secret(application, caplog, db_session) -> None:
    client = application()
    # La base de test, pas celle du développement (qui peut ne pas être migrée).
    client.app.dependency_overrides[get_db] = lambda: db_session

    with caplog.at_level(logging.WARNING, logger="barachap.securite"):
        client.get("/api/v1/moi?secret=abc", headers={"Authorization": "Bearer jeton-secret"})

    [ligne] = [r.getMessage() for r in caplog.records if r.name == "barachap.securite"]
    assert ligne.startswith("Refus 401 GET '/api/v1/moi' visiteur ")
    assert "secret" not in ligne.removeprefix("Refus 401 GET '/api/v1/moi'")
    assert "testclient" not in ligne


def test_base_saturee_sans_detail(application) -> None:
    client = application()

    class Saturee:
        def execute(self, *args: object) -> None:
            raise PoolSature("QueuePool limit of size 10 overflow 20 reached")

        scalar = execute

    client.app.dependency_overrides[get_db] = Saturee

    reponse = client.get("/api/v1/moi", headers={"Authorization": "Bearer x"})

    assert reponse.status_code == 503
    assert reponse.json()["code"] == "serveur_sature"
    assert "QueuePool" not in reponse.text


def test_une_requete_trop_longue_est_interrompue(monkeypatch, database_url) -> None:
    monkeypatch.setenv("DATABASE_URL", database_url)
    monkeypatch.setenv("DB_DELAI_REQUETE_MS", "100")
    get_settings.cache_clear()
    get_engine.cache_clear()
    try:
        with get_engine().connect() as connexion, pytest.raises(OperationalError):
            connexion.execute(text("SELECT pg_sleep(2)"))
    finally:
        get_engine().dispose()
        get_engine.cache_clear()
        get_settings.cache_clear()
