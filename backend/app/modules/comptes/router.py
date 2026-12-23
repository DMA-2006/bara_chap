import uuid
from typing import Annotated

from fastapi import APIRouter, Query, status
from pydantic import BaseModel

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Admin, Client, Interne, UtilisateurCourant
from app.modules.comptes import capacites, service
from app.modules.comptes.models import Role, TypeClient
from app.modules.comptes.schemas import (
    ComptesParRole,
    EntrepriseClient,
    EntrepriseInterne,
    EntrepriseModification,
    EntrepriseModificationAdmin,
    PersonnelCreation,
    UtilisateurLu,
    UtilisateurModification,
)
from app.modules.reparateurs import service as reparateurs
from app.modules.reparateurs.schemas import ReparateurSoi

router = APIRouter()


class MonCompte(BaseModel):
    utilisateur: UtilisateurLu
    entreprise: EntrepriseClient | None = None
    reparateur: ReparateurSoi | None = None
    # Capacités du compte public : client (publie des besoins), prestataire, ou les deux.
    est_client: bool = False
    est_prestataire: bool = False
    # Particulier ou entreprise ; vide pour le personnel et les anciens réparateurs.
    type_compte: TypeClient | None = None
    a_code_secret: bool = False
    a_photo: bool = False
    # Chemin de la photo de profil, à lire avec le jeton (en-tête Authorization).
    photo_url: str | None = None


@router.get("/moi", response_model=MonCompte, tags=["mon compte"])
def mon_compte(utilisateur: UtilisateurCourant, db: DbSession):
    compte = MonCompte(
        utilisateur=UtilisateurLu.model_validate(utilisateur),
        est_client=capacites.est_client(db, utilisateur),
        est_prestataire=capacites.est_prestataire(db, utilisateur),
        type_compte=utilisateur.type_compte,
        a_code_secret=utilisateur.code_secret is not None,
        a_photo=utilisateur.photo_cle is not None,
        photo_url=f"/api/v1/utilisateurs/{utilisateur.id}/photo" if utilisateur.photo_cle else None,
    )
    if compte.est_client:
        compte.entreprise = EntrepriseClient.model_validate(
            service.entreprise_de(db, utilisateur.id)
        )
    if compte.est_prestataire:
        compte.reparateur = ReparateurSoi.model_validate(reparateurs.trouver(db, utilisateur.id))
    return compte


@router.patch("/moi/entreprise", response_model=EntrepriseClient, tags=["mon compte"])
def modifier_mon_entreprise(donnees: EntrepriseModification, client: Client, db: DbSession):
    entreprise = service.entreprise_de(db, client.id)
    return service.modifier_entreprise(db, entreprise, donnees.model_dump(exclude_none=True))


@router.get("/entreprises", response_model=list[EntrepriseInterne], tags=["entreprises"])
def lister_entreprises(interne: Interne, db: DbSession, page: Pagination):
    return service.lister_entreprises(db, page.limite, page.decalage)


@router.get("/entreprises/{entreprise_id}", response_model=EntrepriseInterne, tags=["entreprises"])
def lire_entreprise(entreprise_id: uuid.UUID, interne: Interne, db: DbSession):
    return service.trouver_entreprise(db, entreprise_id)


@router.patch(
    "/admin/entreprises/{entreprise_id}",
    response_model=EntrepriseInterne,
    tags=["entreprises"],
)
def modifier_entreprise(
    entreprise_id: uuid.UUID,
    donnees: EntrepriseModificationAdmin,
    admin: Admin,
    db: DbSession,
):
    entreprise = service.trouver_entreprise(db, entreprise_id)
    return service.modifier_entreprise(db, entreprise, donnees.model_dump(exclude_none=True))


@router.get("/admin/utilisateurs", response_model=list[UtilisateurLu], tags=["utilisateurs"])
def lister_utilisateurs(
    admin: Admin,
    db: DbSession,
    page: Pagination,
    role: Role | None = None,
    q: Annotated[str | None, Query(max_length=120, description="Nom, e-mail ou téléphone")] = None,
):
    return service.lister_utilisateurs(db, role, page.limite, page.decalage, q)


@router.get("/admin/utilisateurs/comptes", response_model=ComptesParRole, tags=["utilisateurs"])
def compter_utilisateurs(admin: Admin, db: DbSession):
    """Combien de comptes par rôle, pour les compteurs de la page Utilisateurs."""
    return service.compter_utilisateurs(db)


@router.post(
    "/admin/utilisateurs",
    response_model=UtilisateurLu,
    status_code=status.HTTP_201_CREATED,
    tags=["utilisateurs"],
)
def creer_personnel(donnees: PersonnelCreation, admin: Admin, db: DbSession):
    utilisateur = service.ajouter_utilisateur(
        db, donnees.email, donnees.telephone, donnees.nom, donnees.role
    )
    db.commit()
    return utilisateur


@router.patch(
    "/admin/utilisateurs/{utilisateur_id}",
    response_model=UtilisateurLu,
    tags=["utilisateurs"],
)
def modifier_utilisateur(
    utilisateur_id: uuid.UUID, donnees: UtilisateurModification, admin: Admin, db: DbSession
):
    return service.modifier_utilisateur(
        db, utilisateur_id, donnees.model_dump(exclude_none=True), admin
    )
