import logging
from typing import Annotated, Protocol

from fastapi import Depends

from app.core.config import get_settings
from app.core.errors import ErreurMetier

logger = logging.getLogger(__name__)


class EnvoiSms(Protocol):
    def envoyer(self, telephone: str, message: str) -> None: ...


class SmsConsole:
    """Développement uniquement : le SMS s'affiche dans le terminal du serveur."""

    def envoyer(self, telephone: str, message: str) -> None:
        # Niveau « warning » pour être visible sans configurer la journalisation.
        logger.warning("[SMS de développement] %s : %s", telephone, message)


def get_envoi_sms() -> EnvoiSms:
    # Aucun fournisseur n'est encore choisi. En production, les codes ne doivent
    # surtout pas finir dans les journaux : mieux vaut refuser l'envoi.
    if get_settings().environment == "prod":
        raise ErreurMetier(503, "sms_indisponible", "Envoi de SMS indisponible")
    return SmsConsole()


ServiceSms = Annotated[EnvoiSms, Depends(get_envoi_sms)]
