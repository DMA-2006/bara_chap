import uuid

from fastapi import APIRouter, Depends, Response, status

from app.core.database import DbSession
from app.core.pagination import Pagination
from app.modules.auth.dependencies import Interne, ReparateurConnecte
from app.modules.devis import marge
from app.modules.echanges.schemas import PieceResume
from app.modules.notifications.dependencies import notifier_apres_la_reponse
from app.modules.offres import service
from app.modules.offres.acces import dossier_visible
from app.modules.offres.models import Offre, TypeOffre
from app.modules.offres.schemas import (
    Consultation,
    OffreInterne,
    OffreReparateur,
    PrixPropose,
)

router = APIRouter()


def _vues_internes(db: DbSession, offres: list[Offre]) -> list[OffreInterne]:
    regles = marge.charger(db)
    vues = []
    for offre in offres:
        vue = OffreInterne.model_validate(offre)
        if vue.cout_total is not None:
            vue.prix_client_minimum = marge.prix_minimum(
                vue.cout_total, regles, complement=offre.type == TypeOffre.COMPLEMENTAIRE
            )
        vues.append(vue)
    return vues


def _vue_reparateur(offre: Offre) -> OffreReparateur:
    # Chaque champ est choisi ici : rien d'autre ne sort vers le réparateur.
    demande = offre.demande
    visible = dossier_visible(offre)
    return OffreReparateur(
        id=offre.id,
        demande_id=demande.id,
        reference=demande.reference,
        categorie=demande.categorie,
        urgence=demande.urgence,
        commune=demande.commune,
        statut=offre.statut,
        peut_repondre=service.peut_repondre(offre),
        description=offre.description if visible else None,
        pieces=[PieceResume.model_validate(p) for p in offre.pieces] if visible else [],
        prix_main_oeuvre=offre.prix_main_oeuvre,
        prix_materiaux=offre.prix_materiaux,
        delai_heures=offre.delai_heures,
        sollicitee_le=offre.sollicitee_le,
        repondu_le=offre.repondu_le,
    )


@router.post(
    "/demandes/{demande_id}/offres",
    response_model=OffreInterne,
    status_code=status.HTTP_201_CREATED,
    responses={200: {"description": "Réparateur déjà consulté : consultation mise à jour"}},
    tags=["offres"],
    dependencies=[Depends(notifier_apres_la_reponse)],
)
def consulter(
    demande_id: uuid.UUID,
    donnees: Consultation,
    interne: Interne,
    db: DbSession,
    response: Response,
):
    offre, creee = service.consulter(db, demande_id, donnees, interne)
    if not creee:
        response.status_code = status.HTTP_200_OK
    return _vues_internes(db, [offre])[0]


@router.get("/demandes/{demande_id}/offres", response_model=list[OffreInterne], tags=["offres"])
def lister(demande_id: uuid.UUID, interne: Interne, db: DbSession):
    return _vues_internes(db, service.lister(db, demande_id))


@router.post(
    "/demandes/{demande_id}/offres/{offre_id}/refuser",
    response_model=OffreInterne,
    tags=["offres"],
)
def refuser(demande_id: uuid.UUID, offre_id: uuid.UUID, interne: Interne, db: DbSession):
    return _vues_internes(db, [service.refuser(db, demande_id, offre_id)])[0]


@router.get("/moi/offres", response_model=list[OffreReparateur], tags=["mon compte"])
def mes_offres(reparateur: ReparateurConnecte, db: DbSession, page: Pagination):
    """Les demandes pour lesquelles BARA'CHAP demande un prix."""
    offres = service.mes_offres(db, reparateur, page.limite, page.decalage)
    return [_vue_reparateur(offre) for offre in offres]


@router.get("/moi/offres/{offre_id}", response_model=OffreReparateur, tags=["mon compte"])
def mon_offre(offre_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return _vue_reparateur(service.mon_offre(db, reparateur, offre_id))


@router.put("/moi/offres/{offre_id}/prix", response_model=OffreReparateur, tags=["mon compte"])
def proposer_prix(
    offre_id: uuid.UUID, donnees: PrixPropose, reparateur: ReparateurConnecte, db: DbSession
):
    """Envoie ou corrige son prix tant que le devis n'est pas parti."""
    return _vue_reparateur(service.proposer_prix(db, reparateur, offre_id, donnees))


@router.post("/moi/offres/{offre_id}/decliner", response_model=OffreReparateur, tags=["mon compte"])
def decliner(offre_id: uuid.UUID, reparateur: ReparateurConnecte, db: DbSession):
    return _vue_reparateur(service.decliner(db, reparateur, offre_id))
