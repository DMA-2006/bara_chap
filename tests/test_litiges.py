"""Litiges : ouverture (T14) et décisions de l'administrateur (T15 à T19)."""

import pytest

from app.modules.interventions import service as interventions
from tests.terrain import DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def signaler(d: DossierTerrain, intervention_id: str, compte=None, motif="Accès refusé"):
    return d.agir(intervention_id, "litige", compte, motif=motif)


@pytest.mark.parametrize("etape", ["affectee", "en_cours", "preuves_envoyees"])
def test_le_client_conteste(d: DossierTerrain, etape: str) -> None:
    mission = getattr(d, etape)()

    reponse = d.contester()

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["statut"] == "EN_LITIGE"
    assert d.vue_client()["etat"] == "en_litige"
    assert d.mission(mission)["etat"] == "en_litige"
    derniere = d.journal()[-1]
    assert (derniere["motif"], derniere["auteur_id"]) == (
        "Le travail n'est pas conforme",
        str(d.cliente.utilisateur.id),
    )
    assert d.contester().status_code == 200  # renvoi
    assert len([x for x in d.journal() if x["nouveau_statut"] == "EN_LITIGE"]) == 1


def test_le_reparateur_signale_un_blocage(d: DossierTerrain) -> None:
    mission = d.affectee()
    assert signaler(d, mission, d.second).status_code == 404

    reponse = signaler(d, mission)

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["etat"] == "en_litige"
    assert d.journal()[-1]["auteur_id"] == str(d.premier.utilisateur.id)
    assert signaler(d, mission).status_code == 200  # renvoi


def test_le_personnel_ouvre_un_litige(d: DossierTerrain) -> None:
    d.affectee()

    assert d.contester(d.operateur).json()["statut"] == "EN_LITIGE"


def test_un_litige_demande_un_motif(d: DossierTerrain) -> None:
    d.affectee()

    assert d.contester(motif="  ").status_code == 422


@pytest.mark.parametrize("etape", ["acceptee", "validee"])
def test_pas_de_litige_hors_des_travaux(d: DossierTerrain, etape: str) -> None:
    getattr(d, etape)()

    assert code(d.contester()) == (409, "litige_impossible")


def test_trop_tard_une_fois_le_delai_passe(d: DossierTerrain) -> None:
    mission = d.preuves_envoyees()
    d.faire_vieillir(mission, 49)  # la tâche planifiée n'a pas encore tourné

    reponse = d.contester()

    assert code(reponse) == (409, "litige_impossible")
    assert d.demande()["statut"] == "VALIDEE"
    assert d.vue_client()["mode_validation"] == "auto"


def test_un_litige_suspend_la_validation_automatique(d: DossierTerrain, db_session) -> None:
    mission = d.preuves_envoyees()
    d.contester()
    d.faire_vieillir(mission, 100)

    assert interventions.valider_les_interventions_echues(db_session).traites == 0
    assert code(d.valider()) == (409, "transition_interdite")


def test_un_litige_suspend_les_paiements_au_reparateur(d: DossierTerrain) -> None:
    mission = d.affectee()
    recu = d.justificatif(mission)
    d.retenir(1_000)
    d.contester()

    assert code(d.verser("materiaux", 1_000, justificatif_id=recu)) == (409, "paiement_suspendu")
    assert code(d.imputer(1_000)) == (409, "paiement_suspendu")
    assert d.a_payer() == []


def test_le_reparateur_ne_travaille_pas_pendant_le_litige(d: DossierTerrain) -> None:
    mission = d.en_cours()
    d.contester()

    assert d.preuve(mission, "apres").status_code == 409
    assert d.agir(mission, "terminer").status_code == 409


# Décisions


def test_reprendre_avant_les_travaux(d: DossierTerrain) -> None:
    mission = d.affectee()
    d.contester()
    assert code(d.trancher("reprendre_travaux")) == (409, "travaux_non_commences")

    reponse = d.trancher("reprendre_avant_travaux")

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["statut"] == "AFFECTEE"
    d.photos(mission, "avant")
    assert d.agir(mission, "demarrer").status_code == 200


def test_reprendre_le_travail_avec_de_nouvelles_photos(d: DossierTerrain) -> None:
    mission = d.preuves_envoyees()
    d.contester()
    assert code(d.trancher("reprendre_avant_travaux")) == (409, "travaux_commences")

    assert d.trancher("reprendre_travaux").json()["statut"] == "EN_COURS"

    assert d.mission(mission)["fin_le"] is None
    assert code(d.agir(mission, "terminer")) == (409, "photos_insuffisantes")
    d.photos(mission, "apres")
    assert d.agir(mission, "terminer").status_code == 200
    assert len(d.vue_client()["photos_apres"]) == 4  # les anciennes restent visibles
    assert d.valider().status_code == 200


def test_changer_de_reparateur(d: DossierTerrain) -> None:
    mission = d.en_cours()
    d.contester()
    assert d.trancher("changer_reparateur").status_code == 422  # indemnité à écrire
    trop = d.trancher("changer_reparateur", indemnite_reparateur=42_001)
    assert code(trop) == (409, "indemnite_excessive")

    reponse = d.trancher("changer_reparateur", indemnite_reparateur=6_000)

    assert reponse.json()["statut"] == "ACCEPTEE"
    assert d.mission(mission)["lieu"] is None
    assert d.verser("main_oeuvre", 6_000).status_code == 201
    offre = d.offre_chiffree(d.second)
    d.donner_photo(d.second)
    assert d.affecter(offre_id=offre).status_code == 201


def test_juger_le_travail_acceptable(d: DossierTerrain) -> None:
    d.preuves_envoyees()
    d.contester()

    reponse = d.trancher("valider")

    assert reponse.json()["statut"] == "VALIDEE"
    vue = d.vue_client()
    assert (vue["etat"], vue["mode_validation"]) == ("validee", "arbitrage")
    assert vue["fin_garantie_le"]
    assert d.verser("main_oeuvre", 30_000).status_code == 201


def test_on_ne_valide_pas_sans_les_photos_apres(d: DossierTerrain) -> None:
    mission = d.en_cours()
    d.contester()
    assert code(d.trancher("valider")) == (409, "photos_insuffisantes")
    assert d.demande()["statut"] == "EN_LITIGE"

    d.trancher("reprendre_travaux")
    d.photos(mission, "apres")
    d.contester()
    assert d.trancher("valider").status_code == 200


def test_valider_abandonne_le_complement_en_attente(d: DossierTerrain) -> None:
    mission = d.en_cours()
    offre = d.complement(mission).json()["complements"][0]["offre_id"]
    d.envoyer_devis(offre, 15_000, objet="Pièce en plus")
    d.photos(mission, "apres")
    d.contester()

    assert d.trancher("valider").status_code == 200

    assert [v["statut"] for v in d.devis()] == ["accepte", "annule"]
    assert d.facturer().json()["montant"] == 60_000


def test_abandonner_la_demande(d: DossierTerrain) -> None:
    mission = d.en_cours()
    d.contester()
    montants = {"montant_retenu_client": 60_001, "indemnite_reparateur": 0}
    assert code(d.trancher("annuler", **montants)) == (409, "retenue_excessive")

    reponse = d.trancher("annuler", montant_retenu_client=10_000, indemnite_reparateur=8_000)

    assert reponse.json()["statut"] == "ANNULEE"
    vue = d.annulation()
    assert (vue["montant_retenu"], vue["a_rembourser"]) == (10_000, 14_000)
    assert d.annulation(d.operateur)["initiative"] == "litige"
    assert d.devis(d.cliente)[0]["statut"] == "annule"
    assert d.mission(mission)["lieu"] is None
    assert d.verser("main_oeuvre", 8_000).status_code == 201
    assert d.finances()["marge"] == 2_000
    # Une erreur d'arbitrage se corrige, dans la limite de ce qui avait été convenu.
    assert d.ajuster(0, indemnite=8_000).status_code == 200
    assert d.annulation()["a_rembourser"] == 24_000


@pytest.mark.parametrize(
    ("decision", "champs"),
    [
        ("annuler", {}),
        ("annuler", {"montant_retenu_client": 0}),
        ("valider", {"indemnite_reparateur": 0}),
        ("reprendre_travaux", {"montant_retenu_client": 0}),
        ("ignorer", {}),
    ],
)
def test_decision_incomplete(d: DossierTerrain, decision, champs) -> None:
    d.en_cours()
    d.contester()

    assert d.trancher(decision, **champs).status_code == 422


def test_rien_a_trancher(d: DossierTerrain) -> None:
    d.en_cours()

    assert code(d.trancher("valider")) == (409, "pas_de_litige")
