"""Le chemin par la route (OSRM), et le repli quand le serveur d'itinéraires manque."""

import pytest

from app.core.config import get_settings
from app.modules.comptes.models import Role
from app.modules.itineraires import service

COCODY = (5.3600, -3.9700)
YOPOUGON = (5.3450, -4.0800)

REPONSE_OSRM = {
    "code": "Ok",
    "routes": [
        {
            "distance": 13_480.0,
            "duration": 1_200.0,
            "geometry": {"coordinates": [[-3.97, 5.36], [-4.01, 5.355], [-4.08, 5.345]]},
        }
    ],
}


@pytest.fixture(autouse=True)
def memoire_vide():
    service.oublier()
    yield
    service.oublier()


@pytest.fixture
def osrm(monkeypatch):
    monkeypatch.setattr(get_settings(), "osrm_url", "http://osrm:5000")
    appels: list[tuple] = []

    def repondre(url, depart, arrivee):
        appels.append((url, depart, arrivee))
        return REPONSE_OSRM

    monkeypatch.setattr(service, "_demander_a_osrm", repondre)
    return appels


def test_le_chemin_suit_la_route(osrm) -> None:
    itineraire = service.calculer(COCODY, YOPOUGON)

    assert not itineraire.approximatif
    assert [(p.latitude, p.longitude) for p in itineraire.points] == [
        (5.36, -3.97),
        (5.355, -4.01),
        (5.345, -4.08),
    ]
    assert itineraire.distance_km == 13.5
    # 20 min sur route dégagée, plus la circulation d'Abidjan.
    assert itineraire.duree_min == 30


def test_un_meme_trajet_ne_relance_pas_le_calcul(osrm) -> None:
    service.calculer(COCODY, YOPOUGON)
    service.calculer((5.36001, -3.97001), YOPOUGON)  # même point à 1 m près

    assert len(osrm) == 1


def test_sans_serveur_un_trait_direct_et_une_estimation(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "osrm_url", "")

    itineraire = service.calculer(COCODY, YOPOUGON)

    assert itineraire.approximatif
    assert len(itineraire.points) == 2
    assert 14 < itineraire.distance_km < 17


def test_serveur_en_panne_on_garde_une_carte(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "osrm_url", "http://osrm:5000")

    def panne(*_):
        raise TimeoutError

    monkeypatch.setattr(service, "_demander_a_osrm", panne)

    assert service.calculer(COCODY, YOPOUGON).approximatif


def test_hors_du_pays_refuse(client, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    reponse = client.get(
        "/api/v1/itineraire",
        params={
            "depart_latitude": 48.85,
            "depart_longitude": 2.35,
            "arrivee_latitude": 5.36,
            "arrivee_longitude": -3.97,
        },
        headers=compte.headers,
    )

    assert reponse.status_code == 422
    assert reponse.json()["code"] == "hors_zone"


def test_la_route_rend_le_chemin(client, creer_compte, osrm) -> None:
    compte = creer_compte(Role.CLIENT)
    reponse = client.get(
        "/api/v1/itineraire",
        params={
            "depart_latitude": COCODY[0],
            "depart_longitude": COCODY[1],
            "arrivee_latitude": YOPOUGON[0],
            "arrivee_longitude": YOPOUGON[1],
        },
        headers=compte.headers,
    )

    assert reponse.status_code == 200
    assert reponse.json()["duree_min"] == 30
