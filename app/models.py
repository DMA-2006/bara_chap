"""Point d'entrée des modèles SQLAlchemy pour Alembic.

Importer ici les modèles de chaque module : un modèle absent de ce fichier est
invisible pour la génération automatique des migrations.
"""

from app.core.database import Base
from app.modules.auth import models as auth
from app.modules.comptes import models as comptes
from app.modules.demandes import models as demandes
from app.modules.devis import models as devis
from app.modules.diagnostics import models as diagnostics
from app.modules.echanges import models as echanges
from app.modules.factures import models as factures
from app.modules.garantie import models as garantie
from app.modules.interventions import models as interventions
from app.modules.notifications import models as notifications
from app.modules.offres import models as offres
from app.modules.paiements import models as paiements
from app.modules.parametres import models as parametres
from app.modules.reparateurs import models as reparateurs
from app.modules.taches import models as taches

__all__ = [
    "Base",
    "auth",
    "comptes",
    "demandes",
    "devis",
    "diagnostics",
    "echanges",
    "factures",
    "garantie",
    "interventions",
    "notifications",
    "offres",
    "paiements",
    "parametres",
    "reparateurs",
    "taches",
]
