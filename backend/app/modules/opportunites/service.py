"""Les besoins publiés qu'un prestataire peut prendre, et son intérêt pour eux."""

import re
import uuid

from sqlalchemy import Select, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.annuaire.service import cle_photo
from app.modules.demandes.models import Demande, Statut
from app.modules.geo import service as geo
from app.modules.offres.models import Offre, TypeOffre
from app.modules.opportunites.models import InteretDemande
from app.modules.opportunites.schemas import InteretInterne, InteretLu, Opportunite
from app.modules.referentiel import Commune, Metier, Point
from app.modules.reparateurs import service as reparateurs
from app.modules.reparateurs.models import Reparateur

# Pas encore de prestataire retenu : le besoin est encore à prendre.
STATUTS_OUVERTS = (Statut.NOUVELLE, Statut.EN_QUALIFICATION)

_COURRIEL = re.compile(r"[\w.+-]+\s*(?:@|\(at\)|\[at\])\s*[\w-]+(?:\s*\.\s*[\w-]+)+", re.I)
# Au moins 8 chiffres, séparés au plus par trois espaces, points, tirets, barres ou
# parenthèses : « 07 07 07 07 07 », « (+225) 07-07-07-07-07 », « 07 . 07 . 07 . 07 . 07 ».
_TELEPHONE = re.compile(r"\+?\d(?:[\s.\-/()]{0,3}\d){7,}")


def masquer_coordonnees(texte: str) -> str:
    """Le client écrit parfois son numéro dans la description : il ne part pas."""
    texte = _COURRIEL.sub("[e-mail masqué]", texte)
    return _TELEPHONE.sub("[numéro masqué]", texte)


def _prestataire_en_regle(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    reparateur = reparateurs.trouver(db, reparateur_id)
    if not reparateur.en_regle:
        raise ErreurMetier(
            409,
            "prestataire_non_valide",
            "Votre profil doit être validé par BARA'CHAP pour voir les besoins publiés",
        )
    return reparateur


def _correspond(reparateur: Reparateur):
    return (
        Demande.statut.in_(STATUTS_OUVERTS),
        Demande.categorie.in_(reparateur.metiers),
        Demande.commune.in_(reparateur.communes),
    )


def _origine(reparateur: Reparateur) -> Point | None:
    """Ma position exacte (je la connais), sinon le centre de ma première commune."""
    point, _ = geo.position_ou_centre(
        reparateur.latitude,
        reparateur.longitude,
        reparateur.communes[0] if reparateur.communes else None,
        decimales=6,
    )
    return point


def _destination(demande: Demande) -> Point | None:
    """Jamais la position du client : arrondie à ≈ 1 km, ou le centre de sa commune."""
    point, _ = geo.position_ou_centre(
        demande.latitude, demande.longitude, demande.commune, geo.DECIMALES_DEMANDE
    )
    return point


def _par_distance(requete: Select, origine: Point) -> Select:
    centres = geo.table_centres()
    latitude = func.coalesce(
        geo.arrondi_sql(Demande.latitude, geo.DECIMALES_DEMANDE), centres.c.latitude
    )
    longitude = func.coalesce(
        geo.arrondi_sql(Demande.longitude, geo.DECIMALES_DEMANDE), centres.c.longitude
    )
    distance = geo.distance_sql(origine[0], origine[1], latitude, longitude)
    return requete.outerjoin(centres, centres.c.commune == Demande.commune).order_by(
        distance.asc().nulls_last()
    )


def lister(
    db: Session,
    reparateur_id: uuid.UUID,
    metier: Metier | None,
    commune: Commune | None,
    limite: int,
    decalage: int,
) -> list[Opportunite]:
    reparateur = _prestataire_en_regle(db, reparateur_id)
    interesse = (
        select(InteretDemande.id)
        .where(
            InteretDemande.demande_id == Demande.id,
            InteretDemande.reparateur_id == reparateur_id,
        )
        .exists()
    )
    requete = select(Demande, interesse).where(*_correspond(reparateur))
    origine = _origine(reparateur)
    if origine is not None:
        requete = _par_distance(requete, origine)
    requete = requete.order_by(Demande.cree_le.desc(), Demande.id)
    if metier:
        requete = requete.where(Demande.categorie == metier.value)
    if commune:
        requete = requete.where(Demande.commune == commune.value)
    lignes = db.execute(requete.limit(limite).offset(decalage)).all()
    return [
        Opportunite(
            id=demande.id,
            reference=demande.reference,
            metier=demande.categorie,
            description=masquer_coordonnees(demande.description),
            commune=demande.commune,
            urgence=demande.urgence,
            cree_le=demande.cree_le,
            deja_interesse=deja,
            distance_km=_distance(origine, _destination(demande)),
        )
        for demande, deja in lignes
    ]


def _distance(origine: Point | None, destination: Point | None) -> float | None:
    if origine is None or destination is None:
        return None
    return geo.distance_publique(origine, destination)


def _opportunite(db: Session, reparateur: Reparateur, demande_id: uuid.UUID) -> Demande:
    demande = db.get(Demande, demande_id)
    if demande is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    if demande.categorie not in reparateur.metiers or demande.commune not in reparateur.communes:
        raise ErreurMetier(
            409, "opportunite_hors_profil", "Ce besoin ne correspond pas à vos services ou zones"
        )
    if demande.statut not in STATUTS_OUVERTS:
        raise ErreurMetier(409, "opportunite_fermee", "Ce besoin n'est plus ouvert")
    return demande


def marquer_interet(
    db: Session, reparateur_id: uuid.UUID, demande_id: uuid.UUID
) -> tuple[InteretLu, bool]:
    """Renvoie (intérêt, créé). Le redire ne change rien."""
    reparateur = _prestataire_en_regle(db, reparateur_id)
    _opportunite(db, reparateur, demande_id)
    creation = db.execute(
        insert(InteretDemande)
        .values(
            id=uuid.uuid4(),
            demande_id=demande_id,
            reparateur_id=reparateur_id,
            cree_le=maintenant(),
        )
        .on_conflict_do_nothing(index_elements=["demande_id", "reparateur_id"])
        .returning(InteretDemande.id)
    ).scalar()
    db.commit()
    interet = db.scalar(
        select(InteretDemande).where(
            InteretDemande.demande_id == demande_id,
            InteretDemande.reparateur_id == reparateur_id,
        )
    )
    return InteretLu(demande_id=demande_id, cree_le=interet.cree_le), creation is not None


def retirer_interet(db: Session, reparateur_id: uuid.UUID, demande_id: uuid.UUID) -> None:
    db.execute(
        delete(InteretDemande).where(
            InteretDemande.demande_id == demande_id,
            InteretDemande.reparateur_id == reparateur_id,
        )
    )
    db.commit()


def lister_interets(db: Session, demande_id: uuid.UUID) -> list[InteretInterne]:
    if db.get(Demande, demande_id) is None:
        raise ErreurMetier(404, "demande_introuvable", "Demande introuvable")
    consulte = (
        select(Offre.id)
        .where(
            Offre.demande_id == demande_id,
            Offre.reparateur_id == InteretDemande.reparateur_id,
            Offre.type == TypeOffre.INITIAL,
        )
        .exists()
    )
    lignes = db.execute(
        select(InteretDemande, Reparateur, consulte)
        .join(Reparateur, Reparateur.utilisateur_id == InteretDemande.reparateur_id)
        .where(InteretDemande.demande_id == demande_id)
        .order_by(InteretDemande.cree_le, InteretDemande.id)
    ).all()
    return [
        InteretInterne(
            reparateur_id=reparateur.utilisateur_id,
            nom=reparateur.nom,
            telephone=reparateur.telephone,
            metiers=reparateur.metiers,
            communes=reparateur.communes,
            disponible=reparateur.disponible,
            a_photo=cle_photo(reparateur) is not None,
            en_regle=reparateur.en_regle,
            deja_consulte=deja,
            cree_le=interet.cree_le,
        )
        for interet, reparateur, deja in lignes
    ]
