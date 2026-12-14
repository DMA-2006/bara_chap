from datetime import datetime

from pydantic import BaseModel


class TacheLue(BaseModel):
    nom: str
    description: str
    # Aucune réussite depuis une heure : le planificateur ne tourne pas, ou la tâche échoue.
    en_retard: bool
    # La dernière exécution ; tout est vide si la tâche n'a jamais tourné.
    debut_le: datetime | None = None
    fin_le: datetime | None = None
    reussie_le: datetime | None = None
    traites: int | None = None
    echecs: int | None = None
    erreur: str | None = None
