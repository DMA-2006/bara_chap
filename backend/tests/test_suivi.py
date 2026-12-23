"""Le suivi du réparateur en route : partage, lecture par le client et l'équipe, fin du trajet."""

from datetime import timedelta

from sqlalchemy import func, select, update

from app.core.horloge import maintenant
from app.modules.comptes.models import Role
from app.modules.suivi import service as suivi
from app.modules.suivi.models import PositionEnRoute
from tests.terrain import LIEU, DossierTerrain

# Un peu plus d'un kilomètre au nord du lieu de l'intervention.
EN_ROUTE = {"latitude": 5.3464, "longitude": -3.9741, "precision_m": 12}


def trajet(intervention_id: str) -> str:
    return f"/api/v1/moi/interventions/{intervention_id}/trajet"


def test_le_client_voit_le_reparateur_approcher(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    avant = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers).json()
    assert avant["etat"] == "inactif"
    assert avant["position"] is None
    assert avant["destination"] == {"latitude": LIEU["latitude"], "longitude": LIEU["longitude"]}

    envoi = terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    assert envoi.status_code == 200, envoi.text

    vue = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers).json()
    assert vue["etat"] == "en_route"
    assert vue["position"] == {"latitude": 5.3464, "longitude": -3.9741}
    assert vue["precision_m"] == 12
    assert 1.0 < vue["distance_km"] < 1.2
    equipe = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.operateur.headers)
    assert equipe.json()["etat"] == "en_route"


def test_un_nouvel_envoi_remplace_le_precedent(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    plus_pres = {**EN_ROUTE, "latitude": 5.3374}
    vue = terrain.http.put(trajet(intervention), json=plus_pres, headers=terrain.premier.headers)

    assert vue.json()["distance_km"] < 0.2
    nombre = terrain.db.scalar(select(func.count()).select_from(PositionEnRoute))
    assert nombre == 1


def test_signal_perdu_puis_arret_du_partage(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    terrain.db.execute(update(PositionEnRoute).values(maj_le=maintenant() - timedelta(minutes=5)))
    terrain.db.commit()

    perdu = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers).json()
    assert perdu["etat"] == "signal_perdu"
    assert perdu["position"] is not None

    arret = terrain.http.post(trajet(intervention) + "/arreter", headers=terrain.premier.headers)
    assert arret.json()["etat"] == "inactif"
    vue = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers).json()
    assert vue["position"] is None


def test_sur_place_la_position_nest_plus_montree(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    terrain.photos(intervention, "avant")
    assert terrain.agir(intervention, "demarrer").status_code == 200

    vue = terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers).json()
    assert vue["etat"] == "arrive"
    assert vue["position"] is None
    refus = terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    assert refus.status_code == 409
    assert refus.json()["code"] == "deja_sur_place"


def test_personne_dautre_ne_suit_ni_ne_partage(
    terrain: DossierTerrain, creer_compte, creer_reparateur_valide
) -> None:
    intervention = terrain.affectee()
    autre_client = creer_compte(Role.CLIENT)
    autre_reparateur = creer_reparateur_valide()

    lecture = terrain.http.get(f"{terrain.base}/suivi", headers=autre_client.headers)
    assert lecture.status_code == 404
    envoi = terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=autre_reparateur.headers)
    assert envoi.status_code == 404
    par_le_client = terrain.http.put(
        trajet(intervention), json=EN_ROUTE, headers=terrain.cliente.headers
    )
    assert par_le_client.status_code == 403


def test_position_invalide_refusee(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    reponse = terrain.http.put(
        trajet(intervention), json={"latitude": 95, "longitude": 0}, headers=terrain.premier.headers
    )
    assert reponse.status_code == 422


def test_les_trajets_finis_sont_effaces(terrain: DossierTerrain) -> None:
    intervention = terrain.affectee()
    terrain.http.put(trajet(intervention), json=EN_ROUTE, headers=terrain.premier.headers)
    assert suivi.effacer_les_trajets_finis(terrain.db).traites == 0

    terrain.http.post(trajet(intervention) + "/arreter", headers=terrain.premier.headers)
    assert suivi.effacer_les_trajets_finis(terrain.db).traites == 1
    assert terrain.db.scalar(select(func.count()).select_from(PositionEnRoute)) == 0
