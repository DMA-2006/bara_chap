"""Travail en plus : rien ne se fait sans devis complémentaire accepté (RG5)."""

import pytest

from app.modules.devis import service as devis_service
from tests.terrain import DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def reponse_au_complement(d: DossierTerrain, intervention_id: str) -> str:
    return d.mission(intervention_id)["complements"][-1]["reponse"]


def signaler(d: DossierTerrain) -> tuple[str, str]:
    """Travaux en cours, complément demandé : (intervention, offre complémentaire)."""
    intervention_id = d.en_cours()
    d.photos(intervention_id, "apres")
    reponse = d.complement(intervention_id)
    assert reponse.status_code == 201, reponse.text
    return intervention_id, reponse.json()["complements"][0]["offre_id"]


def chiffrer(d: DossierTerrain, offre_id: str, prix: int = 12_000, **champs):
    champs = {"objet": "Remplacement du compresseur", **champs}
    return d.envoyer_devis(offre_id, prix, **champs)


def test_le_complement_bloque_la_fin_des_travaux(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)

    assert reponse_au_complement(d, intervention_id) == "en_attente"
    assert code(d.agir(intervention_id, "terminer")) == (409, "complement_en_attente")
    chiffrer(d, offre_id)
    assert reponse_au_complement(d, intervention_id) == "en_attente"
    assert code(d.agir(intervention_id, "terminer")) == (409, "complement_en_attente")


def test_devis_complementaire_accepte(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)

    devis = chiffrer(d, offre_id).json()

    assert (devis["type"], devis["statut"]) == ("complementaire", "envoye")
    assert (devis["prix_client"], devis["acompte"]) == (12_000, 0)
    assert devis["marge"] == 12_000 - 8_000 - 360
    assert d.demande()["statut"] == "EN_COURS"
    vue = d.devis(d.cliente)[-1]
    assert vue["objet"] == "Remplacement du compresseur"

    assert d.repondre(devis["id"], "accepter").json()["statut"] == "accepte"

    assert d.demande()["statut"] == "EN_COURS"
    assert reponse_au_complement(d, intervention_id) == "accepte"
    assert d.agir(intervention_id, "terminer").status_code == 200
    # Le travail initial et son complément restent tous deux dus.
    assert [o["statut"] for o in d.offres()] == ["retenue", "retenue"]
    assert [x["statut"] for x in d.devis()] == ["accepte", "accepte"]


@pytest.mark.parametrize("fin", ["refus", "expiration"])
def test_sans_accord_le_travail_prevu_se_termine(d: DossierTerrain, db_session, fin) -> None:
    intervention_id, offre_id = signaler(d)
    devis = chiffrer(d, offre_id).json()

    if fin == "refus":
        d.repondre(devis["id"], "refuser", motif="Plus tard")
    else:
        d.faire_expirer(devis["id"])
        assert reponse_au_complement(d, intervention_id) == "refuse"
        assert devis_service.expirer_les_devis_echus(db_session).traites == 1

    assert d.demande()["statut"] == "EN_COURS"
    assert reponse_au_complement(d, intervention_id) == "refuse"
    assert d.offres()[-1]["statut"] == "refusee"
    assert d.agir(intervention_id, "terminer").status_code == 200


def test_un_complement_echu_ne_bloque_pas(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)
    d.faire_expirer(chiffrer(d, offre_id).json()["id"])

    # Même sans passage de la tâche d'expiration.
    assert d.agir(intervention_id, "terminer").status_code == 200
    assert d.devis()[-1]["statut"] == "expire"


def test_un_complement_peut_etre_redemande_apres_un_refus(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)
    d.repondre(chiffrer(d, offre_id).json()["id"], "refuser")

    reponse = d.complement(intervention_id)

    assert reponse.status_code == 201
    assert [c["reponse"] for c in reponse.json()["complements"]] == ["refuse", "en_attente"]


def test_barachap_ecarte_la_demande_de_complement(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)

    d.http.post(f"{d.base}/offres/{offre_id}/refuser", headers=d.operateur.headers)

    assert reponse_au_complement(d, intervention_id) == "refuse"
    assert d.agir(intervention_id, "terminer").status_code == 200


def test_le_reparateur_retire_sa_demande(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)
    url = f"/api/v1/moi/offres/{offre_id}/decliner"

    assert d.http.post(url, headers=d.premier.headers).status_code == 200

    assert d.agir(intervention_id, "terminer").status_code == 200


def test_retrait_dun_devis_complementaire(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)
    devis = chiffrer(d, offre_id, 120_000).json()
    url = f"{d.base}/devis/{devis['id']}/retirer"

    d.http.post(url, json={"motif": "Un zéro de trop"}, headers=d.operateur.headers)

    assert d.demande()["statut"] == "EN_COURS"
    assert reponse_au_complement(d, intervention_id) == "en_attente"
    assert code(d.agir(intervention_id, "terminer")) == (409, "complement_en_attente")
    assert chiffrer(d, offre_id).status_code == 201


def test_le_devis_complementaire_doit_etre_explique(d: DossierTerrain) -> None:
    _, offre_id = signaler(d)

    assert code(d.envoyer_devis(offre_id, 12_000)) == (422, "objet_obligatoire")


def test_marge_dun_complement(d: DossierTerrain) -> None:
    _, offre_id = signaler(d)
    # 8 000 F de coût : 20 % suffisent, le minimum de 5 000 F vaut pour l'intervention.
    [_, offre] = d.offres()
    assert offre["prix_client_minimum"] == 10_390

    assert code(chiffrer(d, offre_id, 10_389)) == (409, "marge_insuffisante")
    assert chiffrer(d, offre_id, 10_390).status_code == 201


def test_demande_renvoyee_sans_doublon(d: DossierTerrain) -> None:
    intervention_id, offre_id = signaler(d)

    assert d.complement(intervention_id).status_code == 200
    autre = d.complement(intervention_id, description="Et le thermostat")
    assert code(autre) == (409, "complement_en_attente")
    chiffrer(d, offre_id)
    assert d.complement(intervention_id).status_code == 200
    autre = d.complement(intervention_id, description="Et le thermostat")
    assert code(autre) == (409, "complement_en_attente")
    assert len(d.mission(intervention_id)["complements"]) == 1


def test_materiaux_seuls(d: DossierTerrain) -> None:
    intervention_id = d.en_cours()

    assert d.complement(intervention_id, prix_main_oeuvre=0).status_code == 201


@pytest.mark.parametrize(
    "champs",
    [
        {"prix_main_oeuvre": 0, "prix_materiaux": 0},
        {"prix_materiaux": -1},
        {"description": " "},
        {"prix_client": 10_000},
    ],
)
def test_complement_invalide(d: DossierTerrain, champs) -> None:
    intervention_id = d.en_cours()

    assert d.complement(intervention_id, **champs).status_code == 422


def test_pas_de_complement_avant_le_debut(d: DossierTerrain) -> None:
    intervention_id = d.affectee()

    assert d.complement(intervention_id).status_code == 409


def test_un_complement_nest_pas_une_consultation(d: DossierTerrain) -> None:
    _, offre_id = signaler(d)
    url = f"/api/v1/moi/offres/{offre_id}/prix"
    prix = {"prix_main_oeuvre": 1, "prix_materiaux": 0, "delai_heures": 1}

    liste = d.http.get("/api/v1/moi/offres", headers=d.premier.headers).json()

    assert offre_id not in [o["id"] for o in liste]
    assert d.http.put(url, json=prix, headers=d.premier.headers).status_code == 409


def test_un_complement_accepte_ne_secarte_plus(d: DossierTerrain) -> None:
    _, offre_id = signaler(d)
    d.repondre(chiffrer(d, offre_id).json()["id"], "accepter")
    url = f"{d.base}/offres/{offre_id}/refuser"

    assert code(d.http.post(url, headers=d.operateur.headers)) == (409, "offre_retenue")
