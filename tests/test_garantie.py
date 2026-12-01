"""Retours sous garantie (RG13)."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.horloge import maintenant
from app.modules.interventions.models import Intervention
from tests.terrain import LIEU, DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def retours(d: DossierTerrain, compte=None) -> list[dict]:
    return d.http.get(f"{d.base}/garantie", headers=(compte or d.cliente).headers).json()


def test_signaler_une_panne_revenue(d: DossierTerrain) -> None:
    d.validee()

    premier = d.signaler_panne()
    repete = d.signaler_panne()

    assert (premier.status_code, repete.status_code) == (201, 200)
    assert repete.json() == premier.json()
    assert premier.json()["statut"] == "signale"
    assert code(d.signaler_panne("Autre chose")) == (409, "retour_deja_ouvert")
    assert d.demande()["statut"] == "VALIDEE"  # la garantie ne change pas le statut


def test_pas_de_garantie_avant_la_validation(d: DossierTerrain) -> None:
    d.preuves_envoyees()

    assert code(d.signaler_panne()) == (409, "hors_garantie")


def test_la_garantie_a_une_fin(d: DossierTerrain, db_session) -> None:
    mission = d.validee()
    db_session.execute(
        update(Intervention)
        .where(Intervention.id == uuid.UUID(mission))
        .values(fin_garantie_le=maintenant() - timedelta(minutes=1))
    )
    db_session.commit()

    assert code(d.signaler_panne()) == (409, "garantie_expiree")


def test_la_garantie_court_apres_la_cloture(d: DossierTerrain) -> None:
    d.facturee()
    d.payer(36_000, objet="solde")

    assert d.signaler_panne().status_code == 201


def test_planifier_un_retour_rend_ladresse(d: DossierTerrain) -> None:
    mission = d.validee()
    retour = d.signaler_panne("Appelez-moi au 0102030405").json()["id"]
    assert (d.mission(mission)["lieu"], d.mission(mission)["retours"]) == (None, [])

    reponse = d.planifier_retour(retour)

    assert reponse.status_code == 200, reponse.text
    vue = d.mission(mission)
    assert vue["lieu"]["adresse"] == LIEU["adresse"]
    [prevu] = vue["retours"]
    assert (prevu["statut"], prevu["consigne"]) == ("planifie", "Reprendre le raccord")
    # Les mots du client ne lui parviennent pas.
    assert "0102030405" not in str(vue)
    [cote_client] = retours(d)
    assert cote_client["creneau_debut"] and "consigne" not in cote_client


def test_retour_realise(d: DossierTerrain) -> None:
    mission = d.validee()
    retour = d.signaler_panne().json()["id"]
    assert code(d.cloturer_retour(retour, "realise")) == (409, "retour_clos")
    d.planifier_retour(retour)

    reponse = d.cloturer_retour(retour, "realise")

    assert reponse.json()["statut"] == "realise"
    assert d.cloturer_retour(retour, "realise").status_code == 200  # renvoi
    assert code(d.cloturer_retour(retour, "refuse")) == (409, "retour_clos")
    assert code(d.planifier_retour(retour)) == (409, "retour_clos")
    assert d.mission(mission)["lieu"] is None
    # Une nouvelle panne, un nouveau retour.
    assert d.signaler_panne().status_code == 201


def test_retour_non_honore_puis_retenue(d: DossierTerrain) -> None:
    d.validee()
    retour = d.signaler_panne().json()["id"]

    assert d.cloturer_retour(retour, "non_honore", "Injoignable").status_code == 200

    assert d.retenir(10_000).status_code == 201
    [vue] = retours(d)
    assert (vue["statut"], vue["motif_refus"]) == ("non_honore", None)
    assert retours(d, d.operateur)[0]["cloture_motif"] == "Injoignable"


def test_le_client_apprend_pourquoi_la_panne_nest_pas_couverte(d: DossierTerrain) -> None:
    d.validee()
    retour = d.signaler_panne().json()["id"]

    d.cloturer_retour(retour, "refuse", "Il s'agit d'un autre appareil")

    assert retours(d)[0]["motif_refus"] == "Il s'agit d'un autre appareil"


def test_un_reparateur_suspendu_ne_recoit_pas_de_retour(d: DossierTerrain) -> None:
    d.validee()
    retour = d.signaler_panne().json()["id"]
    url = f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/suspendre"
    assert d.http.post(url, headers=d.admin.headers).status_code == 200

    assert code(d.planifier_retour(retour)) == (409, "reparateur_non_valide")


def test_un_autre_client_ne_signale_rien(d: DossierTerrain, creer_compte) -> None:
    from app.modules.comptes.models import Role

    d.validee()

    assert d.signaler_panne(compte=creer_compte(Role.CLIENT)).status_code == 404
