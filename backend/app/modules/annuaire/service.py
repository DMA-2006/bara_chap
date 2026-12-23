"""Profil public des prestataires, galerie de réalisations et annuaire."""

import re
import unicodedata
import uuid

from fastapi import UploadFile
from sqlalchemy import ColumnElement, Select, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import lire_envoi, preparer_photo
from app.core.horloge import maintenant
from app.core.stockage import Stockage, nouvelle_cle
from app.modules.annuaire.models import PhotoService
from app.modules.annuaire.schemas import (
    MaPosition,
    MonProfilPrestataire,
    PhotoLue,
    PrestataireProfil,
    PrestataireResume,
)
from app.modules.comptes.models import Role, Utilisateur
from app.modules.geo import service as geo
from app.modules.geo.schemas import NouvellePosition
from app.modules.interventions.models import Intervention
from app.modules.referentiel import (
    CENTRES,
    Commune,
    Metier,
    Point,
    commune_la_plus_proche,
    dans_le_pays,
)
from app.modules.reparateurs import service as reparateurs
from app.modules.reparateurs.candidature import MODIFIABLES
from app.modules.reparateurs.models import Reparateur, StatutReparateur

REALISATIONS_MAX = 12
RESUME_MAX = 160
MOTS_MAX = 6

# Recherche sans accents ni casse, sans extension PostgreSQL : translate() caractère par
# caractère. Les deux chaînes ont la même longueur.
_ACCENTS = "àáâãäåèéêëìíîïòóôõöùúûüýÿçñ_"
_SANS_ACCENTS = "aaaaaaeeeeiiiiooooouuuuyycn "
_JOKERS = re.compile(r"[\\%_]")


# Visibilité


def visible(reparateur: Reparateur) -> bool:
    """Figure dans l'annuaire : validé par BARA'CHAP et compte actif."""
    return reparateur.statut == StatutReparateur.VALIDE and reparateur.actif


def _trouver_visible(db: Session, reparateur_id: uuid.UUID, lecteur: Utilisateur) -> Reparateur:
    """Le prestataire lui-même et le personnel voient aussi un profil hors annuaire."""
    reparateur = db.get(Reparateur, reparateur_id)
    autorise = reparateur is not None and (
        visible(reparateur)
        or reparateur.utilisateur_id == lecteur.id
        or lecteur.role in (Role.OPERATEUR, Role.ADMIN)
    )
    if reparateur is None or not autorise:
        raise ErreurMetier(404, "prestataire_introuvable", "Prestataire introuvable")
    return reparateur


# Badges et compteurs


def cle_photo(reparateur: Reparateur) -> str | None:
    """La photo de profil du compte, à défaut la photo du visage envoyée à l'inscription."""
    return reparateur.utilisateur.photo_cle or reparateur.photo_cle


def badges(reparateur: Reparateur) -> list[str]:
    obtenus = []
    # Une inscription en ligne passe par le code envoyé à l'adresse e-mail.
    if reparateur.inscrit_le is not None:
        obtenus.append("email_confirme")
    if cle_photo(reparateur):
        obtenus.append("photo")
    if reparateur.telephone:
        obtenus.append("telephone")
    if reparateur.reference_nom and reparateur.reference_telephone:
        obtenus.append("reference")
    if reparateur.statut == StatutReparateur.VALIDE:
        obtenus.append("valide")
    return obtenus


def _missions_terminees():
    return (
        select(Intervention.reparateur_id, func.count().label("nombre"))
        .where(Intervention.validee_le.is_not(None), Intervention.annulee_le.is_(None))
        .group_by(Intervention.reparateur_id)
        .subquery()
    )


def _nb_missions(db: Session, reparateur_id: uuid.UUID) -> int:
    return db.scalar(
        select(func.count())
        .select_from(Intervention)
        .where(
            Intervention.reparateur_id == reparateur_id,
            Intervention.validee_le.is_not(None),
            Intervention.annulee_le.is_(None),
        )
    )


def _geo_champs(reparateur: Reparateur, origine: Point | None) -> dict:
    """Position publique (arrondie, ou centre de la première commune) et distance."""
    point, approx = geo.position_ou_centre(
        reparateur.latitude,
        reparateur.longitude,
        reparateur.communes[0] if reparateur.communes else None,
        geo.DECIMALES_PRESTATAIRE,
    )
    return {
        "position_approx": {"latitude": point[0], "longitude": point[1]} if point else None,
        "distance_approx": approx,
        "distance_km": geo.distance_publique(origine, point) if origine and point else None,
    }


def _resume_champs(reparateur: Reparateur, missions: int, origine: Point | None = None) -> dict:
    return {
        **_geo_champs(reparateur, origine),
        "id": reparateur.utilisateur_id,
        "nom": reparateur.nom,
        "metiers": reparateur.metiers,
        "communes": reparateur.communes,
        "description": reparateur.description,
        "disponible": reparateur.disponible,
        "horaires": reparateur.horaires or [],
        "telephone": reparateur.telephone,
        "a_photo": cle_photo(reparateur) is not None,
        "nb_missions_terminees": missions,
        "membre_depuis": reparateur.utilisateur.cree_le,
        "badges": badges(reparateur),
    }


def _court(texte: str | None) -> str | None:
    if texte is None or len(texte) <= RESUME_MAX:
        return texte
    return texte[: RESUME_MAX - 1].rstrip() + "…"


# Annuaire


def _sans_accents_sql(expression: ColumnElement) -> ColumnElement:
    return func.translate(func.lower(expression), _ACCENTS, _SANS_ACCENTS)


def _mots(recherche: str) -> list[str]:
    decompose = unicodedata.normalize("NFKD", recherche.lower())
    simple = "".join(c for c in decompose if not unicodedata.combining(c)).replace("_", " ")
    return simple.split()[:MOTS_MAX]


def _filtrer_texte(requete: Select, recherche: str) -> Select:
    texte = _sans_accents_sql(
        func.concat_ws(
            " ",
            Utilisateur.nom,
            Reparateur.description,
            func.array_to_string(Reparateur.metiers, " "),
            func.array_to_string(Reparateur.communes, " "),
        )
    )
    for mot in _mots(recherche):
        motif = "%" + _JOKERS.sub(lambda m: "\\" + m.group(), mot) + "%"
        requete = requete.where(texte.like(motif, escape="\\"))
    return requete


def _par_distance(requete: Select, origine: Point, rayon_km: float | None) -> Select:
    """Trie du plus proche au plus loin, depuis la position publique de chacun."""
    centres = geo.table_centres()
    latitude = func.coalesce(
        geo.arrondi_sql(Reparateur.latitude, geo.DECIMALES_PRESTATAIRE), centres.c.latitude
    )
    longitude = func.coalesce(
        geo.arrondi_sql(Reparateur.longitude, geo.DECIMALES_PRESTATAIRE), centres.c.longitude
    )
    distance = geo.distance_sql(origine[0], origine[1], latitude, longitude)
    requete = requete.outerjoin(centres, centres.c.commune == Reparateur.communes[1])
    if rayon_km is not None:
        requete = requete.where(distance <= rayon_km)
    return requete.order_by(distance.asc().nulls_last())


def rechercher(
    db: Session,
    recherche: str | None,
    metier: Metier | None,
    commune: Commune | None,
    disponible: bool | None,
    limite: int,
    decalage: int,
    origine: Point | None = None,
    rayon_km: float | None = None,
) -> list[PrestataireResume]:
    missions = _missions_terminees()
    nombre = func.coalesce(missions.c.nombre, 0)
    requete = (
        select(Reparateur, nombre)
        .join(Utilisateur, Utilisateur.id == Reparateur.utilisateur_id)
        .outerjoin(missions, missions.c.reparateur_id == Reparateur.utilisateur_id)
        .where(Reparateur.statut == StatutReparateur.VALIDE, Utilisateur.actif.is_(True))
    )
    if origine is not None:
        requete = _par_distance(requete, origine, rayon_km)
    requete = requete.order_by(
        Reparateur.disponible.desc(), nombre.desc(), Utilisateur.nom, Reparateur.utilisateur_id
    )
    if recherche:
        requete = _filtrer_texte(requete, recherche)
    if metier:
        requete = requete.where(Reparateur.metiers.contains([metier.value]))
    if commune:
        requete = requete.where(Reparateur.communes.contains([commune.value]))
    if disponible is not None:
        requete = requete.where(Reparateur.disponible.is_(disponible))
    lignes = db.execute(requete.limit(limite).offset(decalage)).all()
    resumes = []
    for reparateur, nb in lignes:
        champs = _resume_champs(reparateur, nb, origine)
        champs["description"] = _court(reparateur.description)
        resumes.append(PrestataireResume.model_validate(champs))
    return resumes


def _photos(db: Session, reparateur_id: uuid.UUID) -> list[PhotoService]:
    return list(
        db.scalars(
            select(PhotoService)
            .where(PhotoService.reparateur_id == reparateur_id)
            .order_by(PhotoService.cree_le, PhotoService.id)
        )
    )


def _profil_champs(db: Session, reparateur: Reparateur, origine: Point | None = None) -> dict:
    champs = _resume_champs(reparateur, _nb_missions(db, reparateur.utilisateur_id), origine)
    champs["realisations"] = [
        PhotoLue.model_validate(p) for p in _photos(db, reparateur.utilisateur_id)
    ]
    return champs


def profil(
    db: Session, reparateur_id: uuid.UUID, lecteur: Utilisateur, origine: Point | None = None
) -> PrestataireProfil:
    reparateur = _trouver_visible(db, reparateur_id, lecteur)
    return PrestataireProfil.model_validate(_profil_champs(db, reparateur, origine))


def mon_profil(db: Session, reparateur_id: uuid.UUID) -> MonProfilPrestataire:
    reparateur = reparateurs.trouver(db, reparateur_id)
    champs = _profil_champs(db, reparateur)
    champs["statut"] = reparateur.statut
    champs["visible_dans_annuaire"] = visible(reparateur)
    champs["position"] = ma_position(reparateur)
    return MonProfilPrestataire.model_validate(champs)


# Position de base


def ma_position(reparateur: Reparateur) -> MaPosition | None:
    if reparateur.latitude is None or reparateur.longitude is None:
        return None
    commune = commune_la_plus_proche(reparateur.latitude, reparateur.longitude)[0]
    return MaPosition(
        latitude=reparateur.latitude,
        longitude=reparateur.longitude,
        precision_m=reparateur.position_precision_m,
        maj_le=reparateur.position_maj_le,
        commune=commune,
        libelle=CENTRES[commune].libelle,
    )


def changer_position(
    db: Session, reparateur_id: uuid.UUID, nouvelle: NouvellePosition
) -> MaPosition:
    if not dans_le_pays(nouvelle.latitude, nouvelle.longitude):
        raise ErreurMetier(
            422,
            "position_hors_pays",
            "Cette position est hors de la Côte d'Ivoire : réessayer sur place, ou choisir "
            "le lieu sur la carte",
        )
    reparateur = reparateurs.verrouiller(db, reparateur_id)
    reparateur.latitude = nouvelle.latitude
    reparateur.longitude = nouvelle.longitude
    reparateur.position_precision_m = nouvelle.precision_m
    reparateur.position_maj_le = maintenant()
    db.commit()
    return ma_position(reparateur)


def lire_photo_profil(
    db: Session, stockage: Stockage, reparateur_id: uuid.UUID, lecteur: Utilisateur
) -> bytes:
    cle = cle_photo(_trouver_visible(db, reparateur_id, lecteur))
    if cle is None:
        raise ErreurMetier(404, "fichier_introuvable", "Fichier introuvable")
    return stockage.lire(cle)


# Modification du profil


def modifier_profil(db: Session, reparateur_id: uuid.UUID, changements: dict) -> None:
    reparateur = reparateurs.verrouiller(db, reparateur_id)
    if "description" in changements:
        reparateur.description = changements.pop("description") or None
    if "horaires" in changements:
        plages = changements.pop("horaires") or []
        reparateur.horaires = [dict(p) for p in plages]
    # Les autres champs ne s'effacent pas : null ne change rien.
    changements = {champ: valeur for champ, valeur in changements.items() if valeur is not None}
    nouveaux = set(changements.get("metiers", reparateur.metiers)) - set(reparateur.metiers)
    if nouveaux and reparateur.statut not in MODIFIABLES:
        # Un métier se fait valider : on peut en retirer, pas en ajouter.
        raise ErreurMetier(
            409,
            "metiers_a_faire_valider",
            "Pour ajouter un métier, contactez BARA'CHAP : il doit être vérifié",
        )
    for champ, valeur in changements.items():
        setattr(reparateur, champ, valeur)
    db.commit()


# Galerie de réalisations


def ajouter_realisation(
    db: Session,
    stockage: Stockage,
    reparateur_id: uuid.UUID,
    envoi: UploadFile,
    legende: str | None,
    cle_envoi: uuid.UUID | None,
) -> tuple[PhotoService, bool]:
    """Renvoie (photo, créée). Un renvoi avec la même cle_envoi rend la photo déjà reçue."""
    reparateurs.verrouiller(db, reparateur_id)
    if cle_envoi is not None:
        deja = db.scalar(
            select(PhotoService).where(
                PhotoService.reparateur_id == reparateur_id, PhotoService.cle_envoi == cle_envoi
            )
        )
        if deja:
            return deja, False
    nombre = db.scalar(
        select(func.count())
        .select_from(PhotoService)
        .where(PhotoService.reparateur_id == reparateur_id)
    )
    if nombre >= REALISATIONS_MAX:
        raise ErreurMetier(
            409, "trop_de_realisations", f"{REALISATIONS_MAX} photos de réalisations au maximum"
        )
    contenu = lire_envoi(envoi, get_settings().taille_max_photo_recue)
    pret = preparer_photo(contenu)
    cle = nouvelle_cle(f"reparateurs/{reparateur_id}/realisations", pret.extension)
    stockage.ecrire(cle, pret.contenu)
    photo = PhotoService(
        reparateur_id=reparateur_id,
        cle_envoi=cle_envoi,
        cle=cle,
        legende=legende or None,
        cree_le=maintenant(),
    )
    try:
        db.add(photo)
        db.commit()
    except Exception:
        stockage.supprimer(cle)
        raise
    return photo, True


def _photo(db: Session, reparateur_id: uuid.UUID, photo_id: uuid.UUID) -> PhotoService:
    photo = db.get(PhotoService, photo_id)
    if photo is None or photo.reparateur_id != reparateur_id:
        raise ErreurMetier(404, "photo_introuvable", "Photo introuvable")
    return photo


def retirer_realisation(
    db: Session, stockage: Stockage, reparateur_id: uuid.UUID, photo_id: uuid.UUID
) -> None:
    photo = _photo(db, reparateur_id, photo_id)
    cle = photo.cle
    db.delete(photo)
    db.commit()
    stockage.supprimer(cle)


def lire_realisation(
    db: Session,
    stockage: Stockage,
    reparateur_id: uuid.UUID,
    photo_id: uuid.UUID,
    lecteur: Utilisateur,
) -> bytes:
    _trouver_visible(db, reparateur_id, lecteur)
    return stockage.lire(_photo(db, reparateur_id, photo_id).cle)
