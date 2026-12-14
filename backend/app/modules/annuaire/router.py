import uuid
from typing import Annotated

from fastapi import APIRouter, Form, Query, Response, UploadFile, status
from pydantic import StringConstraints

from app.core.database import DbSession
from app.core.errors import ErreurMetier
from app.core.pagination import Pagination
from app.core.stockage import ServiceStockage
from app.modules.annuaire import service
from app.modules.annuaire.schemas import (
    MaPosition,
    MonProfilPrestataire,
    PhotoLue,
    PrestataireProfil,
    PrestataireResume,
    ProfilModification,
)
from app.modules.auth.dependencies import ReparateurConnecte, UtilisateurCourant
from app.modules.geo import service as geo
from app.modules.geo.router import LatitudeQ, LongitudeQ, RayonQ
from app.modules.geo.schemas import NouvellePosition
from app.modules.referentiel import Commune, Metier

router = APIRouter(tags=["annuaire des prestataires"])
MON_PROFIL = ["mon profil prestataire"]
Legende = Annotated[str, StringConstraints(strip_whitespace=True, max_length=140)]


def _image(contenu: bytes) -> Response:
    return Response(
        contenu,
        media_type="image/jpeg",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300"},
    )


@router.get("/prestataires", response_model=list[PrestataireResume])
def rechercher(
    utilisateur: UtilisateurCourant,
    db: DbSession,
    page: Pagination,
    q: Annotated[str | None, Query(max_length=100, description="Nom, description…")] = None,
    metier: Metier | None = None,
    commune: Commune | None = None,
    disponible: bool | None = None,
    lat: LatitudeQ | None = None,
    lng: LongitudeQ | None = None,
    rayon_km: RayonQ | None = None,
):
    """Prestataires validés et actifs. Les disponibles d'abord, puis les plus expérimentés.

    Avec lat et lng : distance de chacun, du plus proche au plus loin ; rayon_km (100 au plus)
    écarte les plus éloignés. Les positions publiées sont arrondies (≈ 110 m).
    """
    origine = geo.origine(lat, lng)
    if rayon_km is not None and origine is None:
        raise ErreurMetier(422, "rayon_sans_position", "Le rayon demande lat et lng")
    return service.rechercher(
        db, q, metier, commune, disponible, page.limite, page.decalage, origine, rayon_km
    )


@router.get("/prestataires/{prestataire_id}", response_model=PrestataireProfil)
def lire_profil(
    prestataire_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    lat: LatitudeQ | None = None,
    lng: LongitudeQ | None = None,
):
    """Avec lat et lng : la distance jusqu'au prestataire."""
    return service.profil(db, prestataire_id, utilisateur, geo.origine(lat, lng))


@router.get("/prestataires/{prestataire_id}/photo", response_class=Response)
def voir_photo(
    prestataire_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    stockage: ServiceStockage,
):
    return _image(service.lire_photo_profil(db, stockage, prestataire_id, utilisateur))


@router.get("/prestataires/{prestataire_id}/realisations/{photo_id}", response_class=Response)
def voir_realisation(
    prestataire_id: uuid.UUID,
    photo_id: uuid.UUID,
    utilisateur: UtilisateurCourant,
    db: DbSession,
    stockage: ServiceStockage,
):
    return _image(service.lire_realisation(db, stockage, prestataire_id, photo_id, utilisateur))


@router.get("/moi/prestataire", response_model=MonProfilPrestataire, tags=MON_PROFIL)
def mon_profil(reparateur: ReparateurConnecte, db: DbSession):
    """Mon profil public tel que les clients le voient, avec mon statut."""
    return service.mon_profil(db, reparateur.id)


@router.patch("/moi/prestataire", response_model=MonProfilPrestataire, tags=MON_PROFIL)
def modifier_mon_profil(corps: ProfilModification, reparateur: ReparateurConnecte, db: DbSession):
    service.modifier_profil(db, reparateur.id, corps.model_dump(mode="json", exclude_unset=True))
    return service.mon_profil(db, reparateur.id)


@router.put("/moi/position", response_model=MaPosition, tags=MON_PROFIL)
def changer_ma_position(corps: NouvellePosition, reparateur: ReparateurConnecte, db: DbSession):
    """Ma position de base (atelier, domicile), en Côte d'Ivoire. L'annuaire n'en publie
    qu'une version arrondie (≈ 110 m)."""
    return service.changer_position(db, reparateur.id, corps)


@router.post(
    "/moi/realisations",
    response_model=PhotoLue,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Photo déjà reçue (même cle_envoi)"}},
    tags=MON_PROFIL,
)
def ajouter_realisation(
    reparateur: ReparateurConnecte,
    db: DbSession,
    stockage: ServiceStockage,
    response: Response,
    fichier: UploadFile,
    legende: Annotated[Legende | None, Form()] = None,
    cle_envoi: Annotated[uuid.UUID | None, Form()] = None,
):
    """Photo d'un travail déjà fait (JPEG, PNG, WebP), 12 au maximum."""
    photo, creee = service.ajouter_realisation(
        db, stockage, reparateur.id, fichier, legende, cle_envoi
    )
    if not creee:
        response.status_code = status.HTTP_200_OK
    return photo


@router.delete(
    "/moi/realisations/{photo_id}", status_code=status.HTTP_204_NO_CONTENT, tags=MON_PROFIL
)
def retirer_realisation(
    photo_id: uuid.UUID,
    reparateur: ReparateurConnecte,
    db: DbSession,
    stockage: ServiceStockage,
) -> None:
    service.retirer_realisation(db, stockage, reparateur.id, photo_id)
