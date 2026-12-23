"""Distances et positions publiques : calculs locaux, sans service externe.

Une position publiée est toujours arrondie : celle d'un prestataire à 3 décimales (≈ 110 m),
celle d'une demande à 2 décimales (≈ 1,1 km) et seulement sous forme de distance, pour que la
distance donnée ne permette pas de retrouver l'adresse du client.
"""

from sqlalchemy import Float, Numeric, String, cast, column, func, values
from sqlalchemy.sql.elements import ColumnElement
from sqlalchemy.sql.selectable import Values

from app.core.errors import ErreurMetier
from app.modules.referentiel import (
    CENTRES,
    RAYON_TERRE_KM,
    Point,
    centre,
    commune_la_plus_proche,
    dans_le_pays,
    distance_km,
)

DECIMALES_PRESTATAIRE = 3
DECIMALES_DEMANDE = 2
DECIMALES_DISTANCE = 1


def arrondir(point: Point, decimales: int) -> Point:
    return (round(point[0], decimales), round(point[1], decimales))


def distance_publique(a: Point, b: Point) -> float:
    return round(distance_km(a, b), DECIMALES_DISTANCE)


def centre_commune(commune: str | None) -> Point | None:
    trouve = centre(commune) if commune else None
    return (trouve.latitude, trouve.longitude) if trouve else None


def position_ou_centre(
    latitude: float | None, longitude: float | None, commune: str | None, decimales: int
) -> tuple[Point | None, bool]:
    """(point arrondi, approximatif) : la position connue, sinon le centre de la commune."""
    if latitude is not None and longitude is not None:
        return arrondir((latitude, longitude), decimales), False
    return centre_commune(commune), True


def origine(latitude: float | None, longitude: float | None) -> Point | None:
    """Le point de départ d'une recherche : lat et lng vont ensemble."""
    if (latitude is None) != (longitude is None):
        raise ErreurMetier(
            422, "coordonnees_incompletes", "La latitude et la longitude vont ensemble"
        )
    return None if latitude is None or longitude is None else (latitude, longitude)


def localiser(latitude: float, longitude: float) -> dict:
    commune, distance = commune_la_plus_proche(latitude, longitude)
    trouve = CENTRES[commune]
    return {
        "commune": commune,
        "libelle": trouve.libelle,
        "ville": trouve.ville,
        "distance_km": round(distance, DECIMALES_DISTANCE),
        "dans_le_pays": dans_le_pays(latitude, longitude),
    }


# Les mêmes calculs en SQL, pour trier et filtrer avant la pagination.


def table_centres() -> Values:
    return values(
        column("commune", String),
        column("latitude", Float),
        column("longitude", Float),
        name="centre_commune",
    ).data([(code.value, c.latitude, c.longitude) for code, c in CENTRES.items()])


def arrondi_sql(valeur: ColumnElement, decimales: int) -> ColumnElement:
    return cast(func.round(cast(valeur, Numeric), decimales), Float)


def distance_sql(
    lat_a: ColumnElement | float,
    lng_a: ColumnElement | float,
    lat_b: ColumnElement | float,
    lng_b: ColumnElement | float,
) -> ColumnElement:
    """Haversine dans PostgreSQL, en kilomètres."""
    phi_a, phi_b = func.radians(lat_a), func.radians(lat_b)
    demi_lat = func.sin((func.radians(lat_b) - phi_a) / 2)
    demi_lng = func.sin((func.radians(lng_b) - func.radians(lng_a)) / 2)
    h = demi_lat * demi_lat + func.cos(phi_a) * func.cos(phi_b) * demi_lng * demi_lng
    return 2 * RAYON_TERRE_KM * func.asin(func.least(1.0, func.sqrt(h)))
