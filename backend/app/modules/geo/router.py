from typing import Annotated

from fastapi import APIRouter, Query

from app.modules.geo import service
from app.modules.geo.schemas import CommuneProche

router = APIRouter(tags=["géolocalisation"])

LatitudeQ = Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)]
LongitudeQ = Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)]
RAYON_MAX_KM = 100
RayonQ = Annotated[
    float,
    Query(gt=0, le=RAYON_MAX_KM, allow_inf_nan=False, description="Exige lat et lng"),
]


@router.get("/geo/commune", response_model=CommuneProche)
def commune_proche(lat: LatitudeQ, lng: LongitudeQ):
    """La commune la plus proche d'un point GPS. Sans connexion (inscription), calcul local."""
    return service.localiser(lat, lng)
