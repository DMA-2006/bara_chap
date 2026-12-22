from fastapi import APIRouter

from app.api import health
from app.modules.activite import router as activite
from app.modules.annuaire import router as annuaire
from app.modules.auth import router as auth
from app.modules.auth import router_courriel as courriel
from app.modules.auth import router_moi as moi
from app.modules.comptes import router as comptes
from app.modules.demandes import router as demandes
from app.modules.devis import router as devis
from app.modules.diagnostics import router as diagnostics
from app.modules.echanges import router as echanges
from app.modules.factures import router as factures
from app.modules.garantie import router as garantie
from app.modules.geo import router as geo
from app.modules.indicateurs import router as indicateurs
from app.modules.interventions import router as interventions
from app.modules.itineraires import router as itineraires
from app.modules.litiges import router as litiges
from app.modules.offres import router as offres
from app.modules.opportunites import router as opportunites
from app.modules.paiements import finances_router as finances
from app.modules.paiements import router as paiements
from app.modules.parametres import router as parametres
from app.modules.reparateurs import router as reparateurs
from app.modules.suivi import router as suivi
from app.modules.taches import router as taches
from app.modules.tracabilite import router as tracabilite

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(comptes.router)
api_router.include_router(moi.router)
api_router.include_router(reparateurs.router)
api_router.include_router(parametres.router)
api_router.include_router(courriel.router)
api_router.include_router(demandes.router)
api_router.include_router(echanges.router)
api_router.include_router(offres.router)
api_router.include_router(diagnostics.router)
api_router.include_router(devis.router)
api_router.include_router(paiements.router)
api_router.include_router(interventions.router)
api_router.include_router(litiges.router)
api_router.include_router(factures.router)
api_router.include_router(finances.router)
api_router.include_router(garantie.router)
api_router.include_router(indicateurs.router)
api_router.include_router(taches.router)
# Profils & marché (v2) : annuaire, opportunités, tableaux de bord.
api_router.include_router(annuaire.router)
api_router.include_router(opportunites.router)
api_router.include_router(activite.router)
api_router.include_router(geo.router)
api_router.include_router(itineraires.router)
api_router.include_router(suivi.router)
api_router.include_router(tracabilite.router)
