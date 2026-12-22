from pydantic import BaseModel, Field


class PointChemin(BaseModel):
    latitude: float
    longitude: float


class Itineraire(BaseModel):
    """Le chemin par la route entre deux points, comme sur un GPS."""

    points: list[PointChemin] = Field(description="Le tracé, du départ à l'arrivée")
    distance_km: float = Field(description="Par la route, 1 décimale")
    duree_min: int = Field(description="Temps de trajet estimé en voiture ou à moto, en minutes")
    approximatif: bool = Field(
        description="Calcul d'itinéraire indisponible : trait direct et estimation"
    )
