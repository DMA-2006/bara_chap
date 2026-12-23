"""Calculs de marge (RG2, RG3) et d'acompte (RG6)."""

from dataclasses import replace
from fractions import Fraction

import pytest

from app.modules.devis import marge

# Les valeurs de départ des paramètres.
REGLES = marge.Regles(
    marge_min_taux=200,
    marge_min_montant=5000,
    marge_cible_min_taux=250,
    marge_cible_max_taux=400,
    frais_encaissement_taux=30,
    frais_reversement_taux=0,
    acompte_taux=400,
    validite_heures=48,
)


def test_exemple_du_cahier_des_charges() -> None:
    # 60 000 F facturés, 30 000 F de main-d'œuvre et 12 000 F de matériaux.
    frais = marge.frais(60_000, 42_000, REGLES)

    assert frais == 1800
    assert 60_000 - 42_000 - frais == 16_200
    assert marge.taux(16_200, 60_000) == 270
    assert marge.acompte(60_000, 12_000, REGLES) == 24_000


def test_le_cout_majore_de_25_pour_cent_ne_suffit_pas() -> None:
    # La contrainte « coût x 1,25 » du modèle de données laisse moins de 20 % de marge.
    prix = 42_000 * 125 // 100
    reste = prix - 42_000 - marge.frais(prix, 42_000, REGLES)

    assert reste * 1000 < prix * 200
    assert marge.prix_minimum(42_000, REGLES) == 54_546


def test_sur_un_petit_travail_le_montant_fixe_lemporte() -> None:
    assert marge.prix_minimum(5_000, REGLES) == 10_310


def marge_exacte(prix: int, cout: int, regles: marge.Regles) -> Fraction:
    frais = Fraction(prix * regles.frais_encaissement_taux, 1000) + Fraction(
        cout * regles.frais_reversement_taux, 1000
    )
    return prix - cout - frais


def suffisante(reste: Fraction, prix: int, regles: marge.Regles) -> bool:
    return reste >= regles.marge_min_montant and reste >= Fraction(
        prix * regles.marge_min_taux, 1000
    )


@pytest.mark.parametrize("reversement", [0, 15])
def test_le_prix_minimal_est_le_plus_petit_qui_convient(reversement: int) -> None:
    regles = replace(REGLES, frais_reversement_taux=reversement)

    for cout in range(1, 400_000, 997):
        prix = marge.prix_minimum(cout, regles)

        assert suffisante(marge_exacte(prix, cout, regles), prix, regles)
        assert not suffisante(marge_exacte(prix - 1, cout, regles), prix - 1, regles)
        # La marge affichée, frais arrondis, reste au-dessus du minimum.
        for propose in (prix, prix + 1, prix + 7):
            affichee = propose - cout - marge.frais(propose, cout, regles)
            assert suffisante(Fraction(affichee), propose, regles)


def test_les_frais_de_reversement_relevent_le_prix_minimal() -> None:
    avec = replace(REGLES, frais_reversement_taux=10)

    assert marge.prix_minimum(42_000, avec) > marge.prix_minimum(42_000, REGLES)
    assert marge.frais(60_000, 42_000, avec) == 1800 + 420


def test_marge_cible() -> None:
    bas = marge.prix_pour_taux(42_000, 250, REGLES)
    haut = marge.prix_maximum_pour_taux(42_000, 400, REGLES)

    assert (bas, haut) == (58_334, 73_684)


@pytest.mark.parametrize(
    ("prix", "materiaux", "attendu"),
    [
        (60_000, 12_000, 24_000),  # 40 %
        (60_000, 40_000, 40_000),  # au moins les matériaux
        (60_001, 0, 24_001),  # arrondi au franc supérieur
        (30_000, 35_000, 30_000),  # jamais plus que le prix (dérogation)
    ],
)
def test_acompte(prix: int, materiaux: int, attendu: int) -> None:
    assert marge.acompte(prix, materiaux, REGLES) == attendu
