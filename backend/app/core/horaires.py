"""Heures ouvrées de BARA'CHAP. Abidjan vit à l'heure UTC, sans heure d'été.

Les jours fériés ne sont pas pris en compte.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta


@dataclass(frozen=True)
class Horaires:
    ouverture: int  # heure du jour
    fermeture: int  # 24 : jusqu'à minuit
    jours_par_semaine: int  # comptés à partir du lundi : 6 = du lundi au samedi

    def ouvert(self, instant: datetime) -> bool:
        instant = instant.astimezone(UTC)
        return (
            instant.weekday() < self.jours_par_semaine
            and self.ouverture <= instant.hour < self.fermeture
        )

    def duree_ouvree(self, debut: datetime, fin: datetime) -> timedelta:
        """Le temps écoulé entre deux instants pendant les seules heures ouvrées."""
        debut, fin = debut.astimezone(UTC), fin.astimezone(UTC)
        total = timedelta()
        jour = debut.date()
        while jour <= fin.date():
            if jour.weekday() < self.jours_par_semaine:
                minuit = datetime.combine(jour, time(), UTC)
                depuis = max(debut, minuit + timedelta(hours=self.ouverture))
                jusqua = min(fin, minuit + timedelta(hours=self.fermeture))
                total += max(jusqua - depuis, timedelta())
            jour += timedelta(days=1)
        return total
