from fastapi import APIRouter

from app.modules.auth.dependencies import UtilisateurCourant
from app.modules.geo.schemas import Latitude, Longitude
from app.modules.itineraires import service
from app.modules.itineraires.schemas import Itineraire

router = APIRouter(tags=["itinéraires"])


@router.get("/itineraire", response_model=Itineraire)
def itineraire(
    utilisateur: UtilisateurCourant,
    depart_latitude: Latitude,
    depart_longitude: Longitude,
    arrivee_latitude: Latitude,
    arrivee_longitude: Longitude,
):
    """Le chemin par la route, sa longueur et le temps de trajet (comme sur un GPS)."""
    return service.calculer(
        (depart_latitude, depart_longitude), (arrivee_latitude, arrivee_longitude)
    )
