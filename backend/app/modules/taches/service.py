"""Les tâches planifiées : leur liste, leur exécution et leur suivi.

Une tâche ne tourne jamais deux fois en même temps, même avec plusieurs planificateurs :
un verrou PostgreSQL la réserve le temps de son exécution.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.lots import Bilan
from app.core.stockage import get_stockage
from app.modules.auth import service as auth
from app.modules.auth.courriel import envoi_pour
from app.modules.devis import service as devis
from app.modules.factures import relances
from app.modules.interventions import service as interventions
from app.modules.notifications import service as notifications
from app.modules.reparateurs import donnees as donnees_reparateurs
from app.modules.suivi import service as suivi
from app.modules.taches.models import ExecutionTache
from app.modules.taches.schemas import TacheLue

logger = logging.getLogger(__name__)

# Sans réussite depuis ce délai, une tâche est signalée en retard.
DELAI_ALERTE = timedelta(hours=1)


@dataclass(frozen=True)
class Tache:
    nom: str
    description: str
    action: Callable[[Session], Bilan]


# Exécutées dans cet ordre.
TACHES = {
    tache.nom: tache
    for tache in (
        Tache(
            "expirer-devis",
            "Clore les devis restés sans réponse (RG4)",
            devis.expirer_les_devis_echus,
        ),
        Tache(
            "valider-interventions",
            "Valider les travaux restés sans réponse du client (RG9)",
            interventions.valider_les_interventions_echues,
        ),
        Tache(
            "envoyer-notifications",
            "Envoyer les notifications par e-mail qui n'ont pas pu partir tout de suite",
            lambda db: notifications.envoyer_les_notifications(db, lambda: envoi_pour(db)),
        ),
        Tache(
            "relancer-impayes",
            "Envoyer les relances de paiement par e-mail (RG11)",
            lambda db: relances.envoyer_les_relances(db, lambda: envoi_pour(db)),
        ),
        Tache("purger", "Effacer les codes de connexion et les connexions périmés", auth.purger),
        Tache(
            "effacer-trajets",
            "Effacer les positions des réparateurs arrivés ou qui ont arrêté le partage",
            suivi.effacer_les_trajets_finis,
        ),
        Tache(
            "effacer-candidatures",
            "Effacer les documents des inscriptions refusées ou abandonnées",
            lambda db: donnees_reparateurs.effacer_les_candidatures_abandonnees(db, get_stockage()),
        ),
    )
}


def executer(engine: Engine, tache: Tache) -> Bilan | None:
    """Renvoie None si la tâche tourne déjà ailleurs."""
    cle = {"nom": f"tache:{tache.nom}"}
    # Une connexion à part tient le verrou : la tâche, elle, fait un commit par dossier.
    with engine.connect() as verrou:
        pris = verrou.scalar(text("SELECT pg_try_advisory_lock(hashtext(:nom))"), cle)
        verrou.commit()
        if not pris:
            logger.info("%s tourne déjà : ignorée", tache.nom)
            return None
        try:
            with Session(engine, expire_on_commit=False) as db:
                return _executer_et_noter(db, tache)
        finally:
            verrou.execute(text("SELECT pg_advisory_unlock(hashtext(:nom))"), cle)
            verrou.commit()


def _executer_et_noter(db: Session, tache: Tache) -> Bilan:
    suivi = db.get(ExecutionTache, tache.nom)
    if suivi is None:
        suivi = ExecutionTache(nom=tache.nom)
        db.add(suivi)
    suivi.debut_le = maintenant()
    suivi.fin_le = suivi.erreur = None
    suivi.traites = suivi.echecs = 0
    db.commit()

    erreur = None
    try:
        bilan = tache.action(db)
    except Exception as exception:
        db.rollback()
        logger.exception("La tâche %s a échoué", tache.nom)
        bilan = Bilan(echecs=1)
        # Le détail technique reste dans les journaux : il peut contenir des données.
        erreur = (
            exception.message
            if isinstance(exception, ErreurMetier)
            else f"Erreur {type(exception).__name__}"
        )
    if bilan.echecs and erreur is None:
        erreur = f"{bilan.echecs} élément(s) en échec : voir les journaux"

    suivi = db.get_one(ExecutionTache, tache.nom, populate_existing=True)
    suivi.fin_le = maintenant()
    suivi.traites, suivi.echecs = bilan.traites, bilan.echecs
    suivi.erreur = erreur
    if erreur is None:
        suivi.reussie_le = suivi.fin_le
    db.commit()
    return bilan


def executer_tout(engine: Engine) -> dict[str, Bilan]:
    """Une passe de toutes les tâches. Une tâche en panne n'arrête pas les suivantes."""
    bilans = {}
    for tache in TACHES.values():
        try:
            bilan = executer(engine, tache)
        except Exception:  # base injoignable, par exemple : rien n'a pu être noté
            logger.exception("Impossible d'exécuter %s", tache.nom)
            bilan = Bilan(echecs=1)
        if bilan is not None:
            bilans[tache.nom] = bilan
    return bilans


def lister(db: Session) -> list[TacheLue]:
    suivis = {suivi.nom: suivi for suivi in db.scalars(select(ExecutionTache))}
    limite = maintenant() - DELAI_ALERTE
    lignes = []
    for tache in TACHES.values():
        suivi = suivis.get(tache.nom)
        champs = ("debut_le", "fin_le", "reussie_le", "traites", "echecs", "erreur")
        lignes.append(
            TacheLue(
                nom=tache.nom,
                description=tache.description,
                en_retard=not (suivi and suivi.reussie_le and suivi.reussie_le >= limite),
                **{champ: getattr(suivi, champ) for champ in champs if suivi},
            )
        )
    return lignes
