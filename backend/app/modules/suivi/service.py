"""Le suivi du réparateur en route : il partage sa position, le client et l'équipe la voient.

Le partage n'est possible qu'entre l'affectation et le début des travaux. Seule la dernière
position est gardée ; une fois les travaux commencés, elle n'est plus montrée à personne.
"""

import uuid
from datetime import timedelta

from sqlalchemy import delete, or_, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.lots import Bilan
from app.modules.comptes.models import Utilisateur
from app.modules.geo.schemas import NouvellePosition
from app.modules.interventions import service as interventions
from app.modules.interventions.models import Intervention
from app.modules.itineraires import service as itineraires
from app.modules.referentiel import distance_km
from app.modules.suivi.models import PositionEnRoute
from app.modules.suivi.schemas import EtatSuivi, PointSuivi, Suivi

# Sans nouvelle position depuis ce délai, le signal est déclaré perdu.
SIGNAL_PERDU_APRES = timedelta(minutes=2)
# Un trajet arrêté ou fini depuis ce délai est effacé.
GARDE_DES_TRAJETS = timedelta(hours=6)


def _mission_partageable(db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID):
    intervention = interventions.mon_intervention(db, reparateur, intervention_id)
    interventions.exiger_mission_en_main(intervention)
    if intervention.debut_le:
        raise ErreurMetier(409, "deja_sur_place", "Les travaux ont commencé : le trajet est fini")
    return intervention


def partager(
    db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID, position: NouvellePosition
) -> Suivi:
    intervention = _mission_partageable(db, reparateur, intervention_id)
    instant = maintenant()
    valeurs = {
        "latitude": position.latitude,
        "longitude": position.longitude,
        "precision_m": position.precision_m,
        "maj_le": instant,
        "arrete_le": None,
    }
    # Deux envois simultanés ne créent pas deux lignes : la base tranche.
    db.execute(
        insert(PositionEnRoute)
        .values(intervention_id=intervention.id, depart_le=instant, **valeurs)
        .on_conflict_do_update(index_elements=[PositionEnRoute.intervention_id], set_=valeurs)
    )
    db.commit()
    return _vue(db, intervention)


def arreter(db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID) -> Suivi:
    intervention = interventions.mon_intervention(db, reparateur, intervention_id)
    trajet = db.get(PositionEnRoute, intervention.id)
    if trajet and trajet.arrete_le is None:
        trajet.arrete_le = maintenant()
        db.commit()
    return _vue(db, intervention)


def du_reparateur(db: Session, reparateur: Utilisateur, intervention_id: uuid.UUID) -> Suivi:
    return _vue(db, interventions.mon_intervention(db, reparateur, intervention_id))


def de_la_demande(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> Suivi:
    """Pour le client de la demande et l'équipe ; les autres reçoivent « introuvable »."""
    return _vue(db, interventions.courante(db, demande_id, utilisateur))


def _vue(db: Session, intervention: Intervention) -> Suivi:
    # Le lieu ne sert qu'au trajet : une mission retirée ou commencée ne le montre plus
    # (un réparateur remplacé ou une mission finie ne doit plus le lire, RG7).
    if intervention.annulee_le:
        return Suivi(etat=EtatSuivi.INACTIF)
    if intervention.debut_le:
        return Suivi(etat=EtatSuivi.ARRIVE)
    demande = intervention.demande
    destination = (
        PointSuivi(latitude=demande.latitude, longitude=demande.longitude)
        if demande.latitude is not None and demande.longitude is not None
        else None
    )
    trajet = db.get(PositionEnRoute, intervention.id)
    if trajet is None or trajet.arrete_le:
        return Suivi(etat=EtatSuivi.INACTIF, destination=destination)
    perdu = maintenant() - trajet.maj_le > SIGNAL_PERDU_APRES
    distance = (
        round(
            distance_km((trajet.latitude, trajet.longitude), (demande.latitude, demande.longitude)),
            2,
        )
        if destination
        else None
    )
    route = (
        _route((trajet.latitude, trajet.longitude), (demande.latitude, demande.longitude))
        if destination
        else {}
    )
    return Suivi(
        **route,
        etat=EtatSuivi.SIGNAL_PERDU if perdu else EtatSuivi.EN_ROUTE,
        position=PointSuivi(latitude=trajet.latitude, longitude=trajet.longitude),
        precision_m=trajet.precision_m,
        depart_le=trajet.depart_le,
        maj_le=trajet.maj_le,
        destination=destination,
        distance_km=distance,
    )


def _route(depart: tuple[float, float], arrivee: tuple[float, float]) -> dict:
    try:
        itineraire = itineraires.calculer(depart, arrivee)
    except ErreurMetier:
        return {}  # hors du pays : la carte garde le trait direct
    return {
        "chemin": [
            PointSuivi(latitude=p.latitude, longitude=p.longitude) for p in itineraire.points
        ],
        "distance_route_km": itineraire.distance_km,
        "duree_min": itineraire.duree_min,
        "chemin_approximatif": itineraire.approximatif,
    }


def effacer_les_trajets_finis(db: Session) -> Bilan:
    """Les positions d'un trajet arrêté, abandonné ou arrivé ne servent plus à personne."""
    limite = maintenant() - GARDE_DES_TRAJETS
    commences = select(Intervention.id).where(
        or_(Intervention.debut_le.is_not(None), Intervention.annulee_le.is_not(None))
    )
    resultat = db.execute(
        delete(PositionEnRoute).where(
            or_(
                PositionEnRoute.maj_le < limite,
                PositionEnRoute.arrete_le.is_not(None),
                PositionEnRoute.intervention_id.in_(commences),
            )
        )
    )
    db.commit()
    return Bilan(traites=resultat.rowcount)
