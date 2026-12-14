from fastapi import BackgroundTasks

from app.core.database import DbSession
from app.modules.auth.courriel import ServiceCourriel
from app.modules.notifications import service
from app.modules.notifications.models import Notification


def notifier_apres_la_reponse(
    taches: BackgroundTasks, db: DbSession, courriel: ServiceCourriel
) -> None:
    """À mettre sur les routes qui préviennent quelqu'un : l'e-mail part une fois la réponse
    envoyée, sans la retarder. Si la route échoue, rien ne part."""
    a_envoyer: list[Notification] = []
    db.info[service.A_ENVOYER] = a_envoyer
    taches.add_task(service.envoyer_apres_la_reponse, db, lambda: courriel, a_envoyer)
