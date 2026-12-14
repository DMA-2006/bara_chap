from datetime import UTC, datetime, timedelta, timezone

import pytest

from app.core.horaires import Horaires

# Du lundi au samedi, de 8 h à 18 h.
BUREAU = Horaires(ouverture=8, fermeture=18, jours_par_semaine=6)


def le(jour: int, heure: int, minute: int = 0) -> datetime:
    """Mars 2025 : le 3 est un lundi, le 8 un samedi, le 9 un dimanche."""
    return datetime(2025, 3, jour, heure, minute, tzinfo=UTC)


@pytest.mark.parametrize(
    ("instant", "ouvert"),
    [
        (le(3, 8), True),
        (le(3, 17, 59), True),
        (le(3, 7, 59), False),
        (le(3, 18), False),
        (le(8, 10), True),
        (le(9, 10), False),
    ],
)
def test_ouvert(instant, ouvert) -> None:
    assert BUREAU.ouvert(instant) is ouvert


def test_les_heures_sont_celles_dabidjan() -> None:
    # 8 h 30 à Paris l'hiver, c'est 7 h 30 à Abidjan.
    paris = timezone(timedelta(hours=1))

    assert not BUREAU.ouvert(datetime(2025, 3, 3, 8, 30, tzinfo=paris))
    assert BUREAU.ouvert(datetime(2025, 3, 3, 9, 30, tzinfo=paris))


@pytest.mark.parametrize(
    ("debut", "fin", "minutes"),
    [
        (le(3, 10), le(3, 10, 25), 25),
        # La nuit ne compte pas.
        (le(3, 7), le(3, 8, 20), 20),
        (le(3, 22), le(4, 8, 5), 5),
        (le(3, 17, 50), le(4, 8, 10), 20),
        # Ni le dimanche.
        (le(8, 17, 50), le(10, 8, 30), 40),
        (le(9, 9), le(9, 17), 0),
        # Deux journées entières et un morceau.
        (le(3, 8), le(5, 9), 21 * 60),
        (le(3, 11), le(3, 10), 0),
    ],
)
def test_duree_ouvree(debut, fin, minutes) -> None:
    assert BUREAU.duree_ouvree(debut, fin) == timedelta(minutes=minutes)


def test_ouvert_jour_et_nuit() -> None:
    toujours = Horaires(ouverture=0, fermeture=24, jours_par_semaine=7)

    assert toujours.ouvert(le(9, 23, 59))
    assert toujours.duree_ouvree(le(8, 12), le(10, 12)) == timedelta(days=2)
