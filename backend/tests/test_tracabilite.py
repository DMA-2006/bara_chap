"""Transactions, journal des actions et santé de l'API, vus par l'administrateur."""

from datetime import date, timedelta

from app.core.horloge import maintenant
from app.core.mesures import Mesures, percentile
from app.modules.tracabilite.schemas import JourArgent
from app.modules.tracabilite.transactions import bougies
from tests.terrain import DossierTerrain


def jour(n: int, entrant: int) -> JourArgent:
    # 2026-12-07 est un lundi.
    return JourArgent(
        jour=date(2026, 12, 7) + timedelta(days=n), entrant=entrant, sortant=0, nombre=1
    )


def test_une_bougie_par_semaine() -> None:
    semaine = [jour(0, 100), jour(1, 500), jour(2, 50), jour(3, 300)]
    suivante = [jour(7, 80)]

    resultat = bougies(semaine + suivante)

    assert len(resultat) == 2
    premiere = resultat[0]
    assert (premiere.ouverture, premiere.cloture, premiere.haut, premiere.bas) == (
        100,
        300,
        500,
        50,
    )
    assert premiere.total == 950
    assert premiere.meilleur_jour == date(2026, 12, 8)
    assert resultat[1].debut == date(2026, 12, 14)


def test_les_transactions_disent_qui_a_saisi_et_annule(terrain: DossierTerrain) -> None:
    terrain.acceptee()
    paiement = terrain.payer(5_000, moyen="orange_money").json()
    assert terrain.corriger(paiement["id"], "Doublon").status_code == 200

    reponse = terrain.http.get("/api/v1/admin/transactions", headers=terrain.admin.headers)

    assert reponse.status_code == 200
    lignes = reponse.json()
    annulee = next(t for t in lignes if t["id"] == paiement["id"])
    assert annulee["statut"] == "annule"
    assert annulee["annulation_motif"] == "Doublon"
    assert annulee["annule_par_nom"] == terrain.admin.utilisateur.nom
    assert annulee["enregistre_par_nom"] == terrain.admin.utilisateur.nom
    assert annulee["demande_reference"]

    wave = terrain.http.get(
        "/api/v1/admin/transactions", params={"moyen": "wave"}, headers=terrain.admin.headers
    ).json()
    assert wave and all(t["moyen"] == "wave" for t in wave)


def test_le_resume_compte_les_paiements_confirmes(terrain: DossierTerrain) -> None:
    devis = terrain.acceptee()
    annule = terrain.payer(5_000).json()
    terrain.corriger(annule["id"])

    resume = terrain.http.get(
        "/api/v1/admin/transactions/resume", headers=terrain.admin.headers
    ).json()

    assert len(resume["jours"]) == 90
    assert resume["jours"][-1]["jour"] == maintenant().date().isoformat()
    assert resume["totaux"]["entrant"] == devis["acompte"]
    assert resume["totaux"]["annules"] == 1
    assert resume["semaines"][-1]["haut"] == devis["acompte"]


def test_une_periode_trop_longue_est_refusee(terrain: DossierTerrain) -> None:
    reponse = terrain.http.get(
        "/api/v1/admin/transactions/resume",
        params={"depuis": "2024-01-01", "jusqu_au": "2026-01-01"},
        headers=terrain.admin.headers,
    )
    assert reponse.status_code == 422
    assert reponse.json()["code"] == "periode_trop_longue"


def test_le_journal_melange_statuts_et_argent_et_se_pagine(terrain: DossierTerrain) -> None:
    terrain.acceptee()

    page = terrain.http.get(
        "/api/v1/admin/journal", params={"limite": 2}, headers=terrain.admin.headers
    ).json()

    assert len(page["entrees"]) == 2
    assert page["suivant"]
    tout = terrain.http.get("/api/v1/admin/journal", headers=terrain.admin.headers).json()
    genres = {e["genre"] for e in tout["entrees"]}
    assert {"statut", "paiement"} <= genres
    dates = [e["quand"] for e in tout["entrees"]]
    assert dates == sorted(dates, reverse=True)
    suite = terrain.http.get(
        "/api/v1/admin/journal",
        params={"avant": page["suivant"], "limite": 100},
        headers=terrain.admin.headers,
    ).json()
    assert all(e["quand"] < page["suivant"] for e in suite["entrees"])


def test_la_sante_note_les_routes_par_gabarit(terrain: DossierTerrain) -> None:
    terrain.http.get(f"{terrain.base}/suivi", headers=terrain.cliente.headers)

    sante = terrain.http.get("/api/v1/admin/sante", headers=terrain.admin.headers).json()

    assert sante["base_ok"] is True
    assert sante["requetes"] > 0
    routes = {r["route"] for r in sante["routes_lentes"]}
    assert not any(terrain.id in r for r in routes)


def test_mesures_bornees_et_percentiles() -> None:
    mesures = Mesures()
    for n in range(1, 101):
        mesures.noter("GET /a", 200, float(n))
    mesures.noter("GET /a", 503, 1.0)
    mesures.noter("GET /b", 404, 1.0)

    assert mesures.requetes == 102
    assert mesures.erreurs_serveur == 1
    assert mesures.refus_client == 1
    assert percentile([float(n) for n in range(1, 101)], 95) == 95.0
    assert percentile([], 50) == 0.0
