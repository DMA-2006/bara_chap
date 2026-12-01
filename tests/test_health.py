import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.config import get_settings
from app.core.database import get_db
from app.main import app, create_app


def test_health_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_returns_503_without_leaking_details(client: TestClient) -> None:
    class BrokenSession:
        def execute(self, *args: object) -> None:
            raise OperationalError("SELECT 1", {}, Exception("mot de passe refusé"))

    app.dependency_overrides[get_db] = BrokenSession

    response = client.get("/api/v1/health")

    assert response.status_code == 503
    assert response.json() == {"detail": "Base de données indisponible"}


@pytest.mark.parametrize(("environment", "expected"), [("dev", 200), ("prod", 404)])
def test_documentation_is_hidden_in_production(
    monkeypatch: pytest.MonkeyPatch, environment: str, expected: int
) -> None:
    monkeypatch.setenv("ENVIRONMENT", environment)
    get_settings.cache_clear()
    try:
        with TestClient(create_app()) as test_client:
            assert test_client.get("/docs").status_code == expected
            assert test_client.get("/openapi.json").status_code == expected
    finally:
        get_settings.cache_clear()
