"""Calculs d'argent d'un devis (RG2, RG3, RG6). Montants entiers en FCFA, taux en pour mille.

La marge est ce qui reste du prix client après le coût du réparateur et les frais de
paiement. Elle doit atteindre à la fois un taux du prix client et un montant fixe.
"""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.modules.parametres import service as parametres
from app.modules.parametres.service import Cle

# Borne de saisie d'un montant, bien au-delà d'un petit travail.
MONTANT_MAX = 100_000_000


@dataclass(frozen=True)
class Regles:
    marge_min_taux: int
    marge_min_montant: int
    marge_cible_min_taux: int
    marge_cible_max_taux: int
    frais_encaissement_taux: int
    frais_reversement_taux: int
    acompte_taux: int
    validite_heures: int


def charger(db: Session) -> Regles:
    def lire(cle: Cle) -> int:
        return parametres.lire(db, cle)

    return Regles(
        marge_min_taux=lire(Cle.MARGE_MIN_TAUX),
        marge_min_montant=lire(Cle.MARGE_MIN_MONTANT),
        marge_cible_min_taux=lire(Cle.MARGE_CIBLE_MIN_TAUX),
        marge_cible_max_taux=lire(Cle.MARGE_CIBLE_MAX_TAUX),
        frais_encaissement_taux=lire(Cle.FRAIS_ENCAISSEMENT_TAUX),
        frais_reversement_taux=lire(Cle.FRAIS_REVERSEMENT_TAUX),
        acompte_taux=lire(Cle.ACOMPTE_TAUX),
        validite_heures=lire(Cle.DEVIS_VALIDITE_HEURES),
    )


def _arrondi_superieur(dividende: int, diviseur: int) -> int:
    return -(-dividende // diviseur)


def prix_pour_taux(cout: int, taux: int, regles: Regles) -> int:
    """Plus petit prix client qui laisse une marge d'au moins « taux » pour mille."""
    return _arrondi_superieur(
        cout * (1000 + regles.frais_reversement_taux),
        1000 - regles.frais_encaissement_taux - taux,
    )


def prix_maximum_pour_taux(cout: int, taux: int, regles: Regles) -> int:
    """Plus grand prix client dont la marge ne dépasse pas « taux » pour mille."""
    return (
        cout
        * (1000 + regles.frais_reversement_taux)
        // (1000 - regles.frais_encaissement_taux - taux)
    )


def prix_minimum(cout: int, regles: Regles, complement: bool = False) -> int:
    """RG2 : un devis en dessous de ce prix demande une dérogation.

    Le montant fixe vaut « par intervention » : le devis initial l'a déjà apporté, un
    complément ne doit respecter que le taux.
    """
    pour_le_taux = prix_pour_taux(cout, regles.marge_min_taux, regles)
    if complement:
        return pour_le_taux
    pour_le_montant = _arrondi_superieur(
        cout * (1000 + regles.frais_reversement_taux) + 1000 * regles.marge_min_montant,
        1000 - regles.frais_encaissement_taux,
    )
    return max(pour_le_taux, pour_le_montant)


def frais(prix_client: int, cout: int, regles: Regles) -> int:
    """Frais de paiement estimés, à l'encaissement et au reversement.

    Arrondis au franc inférieur : un devis au-dessus du prix minimal n'affiche ainsi
    jamais une marge sous le minimum à cause d'un arrondi.
    """
    return (
        prix_client * regles.frais_encaissement_taux // 1000
        + cout * regles.frais_reversement_taux // 1000
    )


def acompte(prix_client: int, materiaux: int, regles: Regles) -> int:
    """RG6 : une part du prix, au moins les matériaux, au plus le prix."""
    part = _arrondi_superieur(prix_client * regles.acompte_taux, 1000)
    return min(prix_client, max(part, materiaux))


def taux(marge: int, prix_client: int) -> int:
    """Taux de marge en pour mille, arrondi vers le bas."""
    return marge * 1000 // prix_client
