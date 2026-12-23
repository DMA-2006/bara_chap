"""L'itinéraire par la route, calculé par un serveur OSRM hébergé avec nous (carte
OpenStreetMap de la Côte d'Ivoire) : les positions ne quittent pas nos serveurs.

Sans serveur OSRM (non configuré, arrêté, trop lent), on rend un trait direct et une
estimation, marqués « approximatif » : la carte reste utile au lieu de tomber en panne.
"""

import json
import logging
import urllib.request
from collections import OrderedDict
from threading import Lock

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.modules.itineraires.schemas import Itineraire, PointChemin
from app.modules.referentiel import distance_km

journal = logging.getLogger(__name__)

# Le pays, large : en dehors, aucun itinéraire (le service n'est pas un relais public).
LATITUDES = (4.0, 11.0)
LONGITUDES = (-9.0, -2.0)
# OSRM compte sur des routes dégagées ; Abidjan ne l'est pas. Hypothèse à affiner avec les
# trajets réels des réparateurs.
FACTEUR_CIRCULATION = 1.5
# Sans itinéraire : la route fait environ 1,3 fois le vol d'oiseau, à 20 km/h en ville.
DETOUR_ESTIME = 1.3
VITESSE_ESTIMEE_KMH = 20
DELAI_OSRM_S = 3
# Les chemins déjà calculés (points arrondis à ~10 m) : un suivi relu toutes les 10 s ne
# relance pas le calcul tant que personne n'a bougé.
TAILLE_MEMOIRE = 512

Point = tuple[float, float]

_memoire: OrderedDict[tuple[Point, Point], Itineraire] = OrderedDict()
_verrou = Lock()


def _dans_le_pays(point: Point) -> bool:
    latitude, longitude = point
    return LATITUDES[0] <= latitude <= LATITUDES[1] and LONGITUDES[0] <= longitude <= LONGITUDES[1]


def _arrondi(point: Point) -> Point:
    return (round(point[0], 4), round(point[1], 4))


def _direct(depart: Point, arrivee: Point) -> Itineraire:
    km = distance_km(depart, arrivee) * DETOUR_ESTIME
    return Itineraire(
        points=[PointChemin(latitude=p[0], longitude=p[1]) for p in (depart, arrivee)],
        distance_km=round(km, 1),
        duree_min=max(1, round(km / VITESSE_ESTIMEE_KMH * 60)),
        approximatif=True,
    )


def _demander_a_osrm(url: str, depart: Point, arrivee: Point) -> dict:
    coordonnees = f"{depart[1]},{depart[0]};{arrivee[1]},{arrivee[0]}"
    adresse = f"{url.rstrip('/')}/route/v1/driving/{coordonnees}?overview=full&geometries=geojson"
    # L'adresse vient de la configuration (http ou https, vérifié au démarrage), jamais d'un
    # utilisateur ; les coordonnées sont des nombres déjà validés.
    requete = urllib.request.Request(adresse, headers={"Accept": "application/json"})  # noqa: S310
    with urllib.request.urlopen(requete, timeout=DELAI_OSRM_S) as reponse:  # noqa: S310
        return json.load(reponse)


def _lire_osrm(reponse: dict) -> Itineraire | None:
    routes = reponse.get("routes") or []
    if reponse.get("code") != "Ok" or not routes:
        return None
    route = routes[0]
    points = [
        PointChemin(latitude=round(lat, 6), longitude=round(lng, 6))
        for lng, lat in route["geometry"]["coordinates"]
    ]
    if len(points) < 2:
        return None
    return Itineraire(
        points=points,
        distance_km=round(route["distance"] / 1000, 1),
        duree_min=max(1, round(route["duration"] * FACTEUR_CIRCULATION / 60)),
        approximatif=False,
    )


def calculer(depart: Point, arrivee: Point) -> Itineraire:
    if not (_dans_le_pays(depart) and _dans_le_pays(arrivee)):
        raise ErreurMetier(422, "hors_zone", "Itinéraire possible en Côte d'Ivoire seulement")
    url = get_settings().osrm_url
    if not url:
        return _direct(depart, arrivee)
    cle = (_arrondi(depart), _arrondi(arrivee))
    with _verrou:
        if cle in _memoire:
            _memoire.move_to_end(cle)
            return _memoire[cle]
    try:
        itineraire = _lire_osrm(_demander_a_osrm(url, depart, arrivee))
    except (OSError, ValueError, KeyError, TypeError) as erreur:
        # urllib.error.URLError et les délais dépassés sont des OSError.
        journal.warning("osrm_indisponible", extra={"erreur": type(erreur).__name__})
        return _direct(depart, arrivee)
    if itineraire is None:
        return _direct(depart, arrivee)
    with _verrou:
        _memoire[cle] = itineraire
        while len(_memoire) > TAILLE_MEMOIRE:
            _memoire.popitem(last=False)
    return itineraire


def oublier() -> None:
    """Vide la mémoire des chemins (tests)."""
    with _verrou:
        _memoire.clear()
