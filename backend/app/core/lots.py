"""Traitements par lots des tâches planifiées."""

import logging
from collections.abc import Callable, Iterable
from dataclasses import dataclass

from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)


@dataclass
class Bilan:
    traites: int = 0
    echecs: int = 0


def traiter_un_par_un[Element](
    db: Session, elements: Iterable[Element], action: Callable[[Element], int]
) -> Bilan:
    """Un commit par élément : un dossier en erreur ne bloque pas les autres.

    L'action renvoie le nombre de choses faites sur l'élément (0 s'il n'y avait rien).
    """
    bilan = Bilan()
    for element in elements:
        try:
            faits = int(action(element))
            db.commit()
            bilan.traites += faits
        except Exception:
            db.rollback()
            logger.exception("Échec du traitement de %s", element)
            bilan.echecs += 1
    return bilan
