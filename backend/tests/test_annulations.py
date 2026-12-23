"""Annulations avec argent en jeu (T20 à T22, RG14) et remboursements."""

import pytest

from tests.terrain import DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def test_gratuite_avant_laffectation(d: DossierTerrain) -> None:
    d.acceptee()

    reponse = d.annuler()

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["statut"] == "ANNULEE"
    vue = d.annulation()
    assert set(vue) == {
        "demande_id",
        "montant_retenu",
        "reste_a_payer",
        "a_rembourser",
        "decidee_le",
    }
    assert (vue["montant_retenu"], vue["a_rembourser"], vue["reste_a_payer"]) == (0, 24_000, 0)
    assert d.devis(d.cliente)[0]["statut"] == "annule"
    assert d.offres()[0]["statut"] == "refusee"


def test_remboursement_de_lacompte(d: DossierTerrain) -> None:
    d.acceptee()
    d.annuler()

    trop = d.payer(24_001, objet="remboursement")
    assert code(trop) == (409, "remboursement_excessif")
    assert d.payer(24_000, objet="remboursement").status_code == 201

    assert d.annulation()["a_rembourser"] == 0
    versements = d.http.get(f"{d.base}/paiements", headers=d.cliente.headers).json()
    assert [v["objet"] for v in versements] == ["acompte", "remboursement"]
    assert code(d.payer(1, objet="remboursement")) == (409, "remboursement_excessif")
    assert d.finances()["marge"] == 0


def test_un_versement_partiel_se_rembourse(d: DossierTerrain) -> None:
    d.accord()
    d.payer(5_000)

    assert d.annuler().status_code == 200

    assert d.annulation()["a_rembourser"] == 5_000


def test_apres_affectation_le_client_paie_le_deplacement(d: DossierTerrain) -> None:
    mission = d.affectee()

    reponse = d.annuler(motif="Plus besoin")

    assert reponse.status_code == 200, reponse.text
    vue = d.annulation()
    assert (vue["montant_retenu"], vue["a_rembourser"]) == (5_000, 19_000)
    interne = d.annulation(d.operateur)
    assert (interne["initiative"], interne["retenue_max"]) == ("client", 17_000)
    retiree = d.mission(mission)
    assert (retiree["etat"], retiree["lieu"]) == ("annulee", None)
    assert d.finances()["marge"] == 5_000


def test_les_frais_de_deplacement_sont_un_parametre(d: DossierTerrain) -> None:
    d.regler("frais_deplacement_annulation", 7_500)
    d.affectee()

    d.annuler()

    assert d.annulation()["montant_retenu"] == 7_500


def test_le_personnel_precise_qui_annule(d: DossierTerrain) -> None:
    d.affectee()

    reponse = d.annuler(d.operateur)

    assert code(reponse) == (422, "initiative_obligatoire")
    assert d.demande()["statut"] == "AFFECTEE"


@pytest.mark.parametrize(("du_client", "retenu"), [(True, 5_000), (False, 0)])
def test_annulation_saisie_par_le_personnel(d: DossierTerrain, du_client, retenu) -> None:
    d.affectee()

    d.annuler(d.operateur, a_la_demande_du_client=du_client)

    assert d.annulation()["montant_retenu"] == retenu


def test_si_barachap_annule_le_client_ne_paie_rien(d: DossierTerrain) -> None:
    d.affectee()
    d.annuler(d.operateur, a_la_demande_du_client=False)

    assert code(d.ajuster(1)) == (409, "retenue_excessive")
    # Le réparateur peut tout de même être indemnisé.
    assert d.ajuster(0, indemnite=3_000).status_code == 200


def test_ajouter_les_materiaux_non_recuperables(d: DossierTerrain) -> None:
    mission = d.affectee()
    d.verser("materiaux", 12_000, justificatif_id=d.justificatif(mission))
    d.annuler()

    assert code(d.ajuster(17_001)) == (409, "retenue_excessive")
    assert code(d.ajuster(17_000, indemnite=42_001)) == (409, "indemnite_excessive")
    reponse = d.ajuster(17_000, indemnite=15_000)

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["indemnite_reparateur"] == 15_000
    vue = d.annulation()
    assert (vue["montant_retenu"], vue["a_rembourser"]) == (17_000, 7_000)
    # 12 000 F déjà avancés : il reste 3 000 F à verser au réparateur.
    assert d.a_payer()[0]["montant"] == 3_000
    assert d.verser("main_oeuvre", 3_000).status_code == 201
    assert d.a_payer() == []
    assert d.finances()["marge"] == 2_000


def test_des_frais_superieurs_au_versement(d: DossierTerrain) -> None:
    d.regler("acompte_taux", 0)
    d.prendre_en_charge()
    devis = d.envoyer_devis(d.offre_chiffree(materiaux=0), 60_000).json()
    d.repondre(devis["id"], "accepter")
    d.donner_photo(d.premier)
    d.localiser()
    d.affecter()

    d.annuler()

    assert d.annulation()["reste_a_payer"] == 5_000
    assert code(d.payer(5_001, objet="solde")) == (409, "montant_excessif")
    assert d.payer(5_000, objet="solde").status_code == 201
    assert d.annulation()["reste_a_payer"] == 0
    assert d.demande()["statut"] == "ANNULEE"


@pytest.mark.parametrize("etape", ["en cours", "preuves", "validée", "litige"])
def test_pas_dannulation_directe_une_fois_les_travaux_commences(
    d: DossierTerrain, etape: str
) -> None:
    {"en cours": d.en_cours, "preuves": d.preuves_envoyees, "validée": d.validee}.get(
        etape, d.en_cours
    )()
    if etape == "litige":
        d.contester()

    for compte in (d.cliente, d.admin):
        assert code(d.annuler(compte)) == (409, "transition_interdite")


def test_aucune_annulation_a_lire(d: DossierTerrain) -> None:
    reponse = d.http.get(f"{d.base}/annulation", headers=d.cliente.headers)

    assert code(reponse) == (404, "annulation_introuvable")
