from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field


class EtatSuivi(StrEnum):
    # Le réparateur ne partage pas sa position (pas encore parti, ou partage arrêté).
    INACTIF = "inactif"
    EN_ROUTE = "en_route"
    # Plus de nouvelle position depuis un moment : réseau coupé, téléphone en veille.
    SIGNAL_PERDU = "signal_perdu"
    # Les travaux ont commencé : il est sur place, sa position n'est plus montrée.
    ARRIVE = "arrive"


class PointSuivi(BaseModel):
    latitude: float
    longitude: float


class Suivi(BaseModel):
    etat: EtatSuivi
    # Montrée en route et quand le signal est perdu (dernière connue), jamais sinon.
    position: PointSuivi | None = None
    precision_m: int | None = None
    depart_le: datetime | None = None
    maj_le: datetime | None = None
    # Le lieu de l'intervention, s'il est connu.
    destination: PointSuivi | None = None
    distance_km: float | None = Field(
        default=None, description="À vol d'oiseau jusqu'au lieu, 2 décimales"
    )
    # Le chemin par la route jusqu'au lieu, pendant le trajet (voir modules/itineraires).
    chemin: list[PointSuivi] | None = None
    distance_route_km: float | None = None
    duree_min: int | None = Field(default=None, description="Temps de trajet restant estimé")
    chemin_approximatif: bool = False
