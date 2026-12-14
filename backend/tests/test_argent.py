"""Paiements, factures, retenues et corrections (T11, T12, T24, RG10)."""

import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy import delete, text, update
from sqlalchemy.exc import DBAPIError

from app.core.horloge import maintenant
from app.modules.comptes.models import Role
from app.modules.factures.models import Facture
from tests.prix import photo
from tests.terrain import DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


@pytest.fixture
def plus_tard(monkeypatch):
    """Avance l'horloge des factures et des paiements : une facture ne se modifie pas."""

    def avancer(**duree) -> None:
        instant = maintenant() + timedelta(**duree)
        for module in (
            "factures.effets",
            "factures.models",
            "factures.service",
            "paiements.finances",
        ):
            monkeypatch.setattr(f"app.modules.{module}.maintenant", lambda: instant)

    return avancer


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def paiements(d: DossierTerrain, compte=None) -> list[dict]:
    reponse = d.http.get(f"{d.base}/paiements", headers=(compte or d.admin).headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def statuts(d: DossierTerrain) -> list[str]:
    return [ligne["nouveau_statut"] for ligne in d.journal()]


# Le parcours du cahier des charges (section 10)


def test_lexemple_du_cahier_des_charges(d: DossierTerrain) -> None:
    devis = d.accord(60_000)
    d.payer(24_000, frais=720)
    d.donner_photo(d.premier)
    d.localiser()
    mission = d.affecter().json()["id"]
    recu = d.justificatif(mission)
    assert d.verser("materiaux", 12_000, justificatif_id=recu).status_code == 201
    d.photos(mission, "avant")
    d.agir(mission, "demarrer")
    d.photos(mission, "apres")
    d.agir(mission, "terminer")
    d.valider()
    assert d.verser("main_oeuvre", 30_000).status_code == 201

    facture = d.facturer()

    assert facture.status_code == 201, facture.text
    assert (facture.json()["montant"], facture.json()["deja_paye"]) == (60_000, 24_000)
    assert facture.json()["reste_a_payer"] == 36_000 == devis["prix_client"] - 24_000
    assert d.demande()["statut"] == "FACTUREE"
    assert d.payer(36_000, objet="solde", frais=1_080).status_code == 201
    assert d.demande()["statut"] == "CLOTUREE"
    assert statuts(d)[-3:] == ["VALIDEE", "FACTUREE", "CLOTUREE"]
    assert (d.facture()["statut"], d.facture()["reste_a_payer"]) == ("payee", 0)

    finances = d.finances()
    assert finances["marge"] == 16_200  # 60 000 − 30 000 − 12 000 − 1 800
    [reparateur] = finances["reparateurs"]
    assert (reparateur["du"], reparateur["paye"], reparateur["reste"]) == (42_000, 42_000, 0)
    assert finances["client"] == {
        "du": 60_000,
        "encaisse": 60_000,
        "rembourse": 0,
        "reste": 0,
        "trop_percu": 0,
    }


# Paiements au réparateur (RG10)


def test_les_materiaux_demandent_un_recu(d: DossierTerrain) -> None:
    mission = d.affectee()
    [photo_avant] = d.photos(mission, "avant", 1)

    sans_recu = d.verser("materiaux", 12_000)
    mauvaise_photo = d.verser("materiaux", 12_000, justificatif_id=photo_avant)
    inconnue = d.verser("materiaux", 12_000, justificatif_id=str(uuid.uuid4()))

    assert sans_recu.status_code == 422
    assert code(mauvaise_photo) == (422, "justificatif_invalide")
    assert code(inconnue) == (422, "justificatif_invalide")
    assert paiements(d)[1:] == []


def test_un_recu_envoye_dans_le_fil_convient(d: DossierTerrain) -> None:
    d.affectee()
    message = d.http.post(
        f"{d.base}/messages/fichier",
        data={"cle_envoi": str(uuid.uuid4())},
        files={"fichier": ("recu.jpg", photo(), "image/jpeg")},
        headers=d.premier.headers,
    )
    piece = message.json()["piece_jointe"]["id"]

    assert d.verser("materiaux", 12_000, justificatif_id=piece).status_code == 201


def test_pas_plus_que_les_materiaux_prevus(d: DossierTerrain) -> None:
    mission = d.affectee()
    recu = d.justificatif(mission)

    trop = d.verser("materiaux", 12_001, justificatif_id=recu)
    assert code(trop) == (409, "montant_non_du")
    assert d.verser("materiaux", 8_000, justificatif_id=recu).status_code == 201
    assert code(d.verser("materiaux", 4_001, justificatif_id=recu)) == (409, "montant_non_du")
    assert d.verser("materiaux", 4_000, justificatif_id=recu).status_code == 201


def test_la_main_doeuvre_attend_la_validation(d: DossierTerrain) -> None:
    mission = d.preuves_envoyees()
    assert code(d.verser("main_oeuvre", 1)) == (409, "montant_non_du")
    assert d.a_payer() == []

    d.valider()

    assert code(d.verser("main_oeuvre", 30_001)) == (409, "montant_non_du")
    assert code(d.verser("main_oeuvre", 1_000, d.second)) == (409, "montant_non_du")
    assert d.verser("main_oeuvre", 30_000).status_code == 201
    # Les matériaux non avancés restent dus, sur justificatif.
    assert d.finances()["reparateurs"][0]["reste"] == 12_000
    recu = d.justificatif(mission)
    assert d.verser("materiaux", 12_000, justificatif_id=recu).status_code == 201
    assert d.finances()["reparateurs"][0]["reste"] == 0


def test_rien_au_reparateur_avant_laffectation(d: DossierTerrain) -> None:
    d.acceptee()

    assert code(d.verser("main_oeuvre", 1_000)) == (409, "montant_non_du")


def test_seul_ladmin_saisit_un_paiement(d: DossierTerrain) -> None:
    d.validee()

    assert d.verser("main_oeuvre", 1_000, compte=d.operateur).status_code == 403


def test_un_paiement_au_reparateur_nest_saisi_quune_fois(d: DossierTerrain) -> None:
    d.validee()

    premier = d.verser("main_oeuvre", 10_000, reference="MO-1")
    repete = d.verser("main_oeuvre", 10_000, reference="mo-1")
    autre_beneficiaire = d.verser("main_oeuvre", 10_000, d.second, reference="MO-1")

    assert (premier.status_code, repete.status_code) == (201, 200)
    assert code(autre_beneficiaire) == (409, "reference_deja_utilisee")


def test_le_client_ne_voit_pas_les_paiements_au_reparateur(d: DossierTerrain) -> None:
    mission = d.validee()
    recu = d.justificatif(mission)
    d.verser("materiaux", 12_000, justificatif_id=recu)
    d.verser("main_oeuvre", 30_000)

    assert [p["objet"] for p in paiements(d, d.cliente)] == ["acompte"]
    assert d.telecharger(d.cliente, recu) == 404
    assert d.telecharger(d.premier, recu) == 200
    assert "justificatifs" not in d.vue_client()
    assert d.mission(mission)["justificatifs"][0]["id"] == recu


def test_un_complement_accepte_sajoute_aux_sommes_dues(d: DossierTerrain) -> None:
    mission = d.en_cours()
    offre = d.complement(mission).json()["complements"][0]["offre_id"]  # 5 000 + 3 000
    devis = d.envoyer_devis(offre, 15_000, objet="Remplacement du compresseur").json()
    d.repondre(devis["id"], "accepter")
    recu = d.justificatif(mission)
    assert d.verser("materiaux", 15_000, justificatif_id=recu).status_code == 201
    d.photos(mission, "apres")
    d.agir(mission, "terminer")
    d.valider()

    facture = d.facturer().json()

    assert facture["montant"] == 75_000
    assert [ligne["montant"] for ligne in facture["lignes"]] == [60_000, 15_000]
    assert facture["lignes"][1]["libelle"] == "Remplacement du compresseur"
    assert d.demande()["reference"] in facture["lignes"][0]["libelle"]
    assert code(d.verser("main_oeuvre", 35_001)) == (409, "montant_non_du")
    assert d.verser("main_oeuvre", 35_000).status_code == 201
    assert d.finances()["reparateurs"][0]["reste"] == 0


# À payer et suivi du réparateur


def test_la_liste_des_reparateurs_a_payer(d: DossierTerrain, plus_tard) -> None:
    d.validee()

    [ligne] = d.a_payer()

    assert (ligne["montant"], ligne["en_retard"]) == (42_000, False)
    assert ligne["numero_paiement"] == d.premier.utilisateur.telephone
    delai = datetime.fromisoformat(ligne["a_payer_avant"]) - datetime.fromisoformat(
        ligne["exigible_depuis"]
    )
    assert delai == timedelta(hours=24)
    plus_tard(hours=25)
    assert d.a_payer()[0]["en_retard"] is True
    d.verser("main_oeuvre", 30_000)
    assert d.a_payer()[0]["montant"] == 12_000


def test_le_reparateur_suit_ses_paiements(d: DossierTerrain) -> None:
    d.validee()
    d.verser("main_oeuvre", 10_000, reference="MO-1", frais=100)

    suivi = d.mes_paiements()

    [recu] = suivi["paiements"]
    assert (recu["montant"], recu["reference_externe"]) == (10_000, "MO-1")
    assert "frais" not in recu
    [attendu] = suivi["a_recevoir"]
    assert (attendu["du"], attendu["paye"], attendu["reste"]) == (42_000, 10_000, 32_000)
    assert d.mes_paiements(d.second) == {
        "a_recevoir": [],
        "paiements": [],
        "retenues": [],
        "solde_retenues": 0,
    }


def test_un_dossier_solde_sort_des_listes(d: DossierTerrain) -> None:
    mission = d.validee()
    d.verser("materiaux", 12_000, justificatif_id=d.justificatif(mission))
    d.verser("main_oeuvre", 30_000)

    assert d.a_payer() == []
    assert d.mes_paiements()["a_recevoir"] == []


# Retenues (RG13)


def test_retenue_prelevee_sur_la_main_doeuvre(d: DossierTerrain) -> None:
    d.validee()
    retenue = d.retenir(5_000)
    assert retenue.status_code == 201, retenue.text

    imputation = d.imputer(5_000)

    assert imputation.status_code == 201, imputation.text
    assert code(d.verser("main_oeuvre", 25_001)) == (409, "montant_non_du")
    assert d.verser("main_oeuvre", 25_000).status_code == 201
    suivi = d.mes_paiements()
    assert suivi["solde_retenues"] == 0
    assert suivi["retenues"][0]["motif"] == "Matériaux à récupérer"
    [attendu] = suivi["a_recevoir"]
    assert (attendu["retenu"], attendu["reste"]) == (5_000, 12_000)


def test_on_ne_preleve_ni_trop_ni_trop_tot(d: DossierTerrain) -> None:
    d.preuves_envoyees()
    d.retenir(50_000)
    assert code(d.imputer(1_000)) == (409, "montant_non_du")  # rien n'est encore dû
    d.valider()

    assert code(d.imputer(30_001)) == (409, "montant_non_du")
    assert d.imputer(30_000).status_code == 201
    assert code(d.imputer(1)) == (409, "montant_non_du")


def test_pas_plus_que_ce_qui_reste_a_retenir(d: DossierTerrain) -> None:
    d.validee()
    d.retenir(3_000)

    assert code(d.imputer(3_001)) == (409, "retenue_insuffisante")


def test_retenues_renvoyees_sans_doublon(d: DossierTerrain) -> None:
    d.validee()
    cle, autre_cle = str(uuid.uuid4()), str(uuid.uuid4())

    premiere = d.retenir(5_000, cle=cle)
    repetee = d.retenir(5_000, cle=cle)
    assert (premiere.status_code, repetee.status_code) == (201, 200)
    assert code(d.retenir(6_000, cle=cle)) == (409, "cle_envoi_reutilisee")

    assert d.imputer(2_000, cle=autre_cle).status_code == 201
    assert d.imputer(2_000, cle=autre_cle).status_code == 200
    assert d.mes_paiements()["solde_retenues"] == 3_000


def test_retenue_sur_un_dossier_etranger(d: DossierTerrain) -> None:
    d.validee()

    assert code(d.retenir(1_000, d.second)) == (409, "reparateur_etranger_au_dossier")


def test_corriger_une_retenue(d: DossierTerrain) -> None:
    d.validee()
    retenue = d.retenir(5_000).json()["id"]
    imputation = d.imputer(5_000).json()["id"]
    annuler = f"/api/v1/admin/retenues/{retenue}/annuler"
    motif = {"motif": "Décidée par erreur"}

    refus = d.http.post(annuler, json=motif, headers=d.admin.headers)
    assert code(refus) == (409, "retenue_deja_prelevee")
    url = f"{d.base}/imputations/{imputation}/annuler"
    assert d.http.post(url, headers=d.admin.headers).status_code == 200
    assert d.http.post(url, headers=d.admin.headers).status_code == 200  # renvoi
    assert d.http.post(annuler, json=motif, headers=d.admin.headers).status_code == 200

    liste = d.http.get(
        f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/retenues", headers=d.admin.headers
    ).json()
    assert liste["solde"] == 0 and liste["retenues"][0]["annulee_le"]
    assert d.mes_paiements()["retenues"] == []
    assert d.verser("main_oeuvre", 30_000).status_code == 201


def test_materiaux_avances_a_un_reparateur_remplace(d: DossierTerrain) -> None:
    mission = d.affectee()
    d.verser("materiaux", 12_000, justificatif_id=d.justificatif(mission))
    d.desaffecter()

    [premier] = d.finances()["reparateurs"]

    assert (premier["du"], premier["trop_verse"]) == (0, 12_000)
    assert d.retenir(12_000).status_code == 201
    assert d.mes_paiements()["solde_retenues"] == 12_000


# Factures


def test_on_facture_le_travail_valide(d: DossierTerrain) -> None:
    d.preuves_envoyees()
    assert code(d.facturer()) == (409, "transition_interdite")
    d.valider()
    assert d.facturer(d.operateur).status_code == 403

    premiere = d.facturer()
    repetee = d.facturer()

    assert (premiere.status_code, repetee.status_code) == (201, 200)
    assert repetee.json() == premiere.json()
    facture = premiere.json()
    annee = datetime.fromisoformat(facture["emise_le"]).year
    assert facture["numero"] == f"F-{annee}-000001"
    delai = datetime.fromisoformat(facture["echeance_le"]) - datetime.fromisoformat(
        facture["emise_le"]
    )
    assert delai == timedelta(days=3)
    assert facture["statut"] == "emise"


def test_une_facture_garde_le_nom_du_jour(d: DossierTerrain) -> None:
    d.facturee()
    avant = d.facture()

    d.http.patch("/api/v1/moi/entreprise", json={"nom": "Nouveau nom"}, headers=d.cliente.headers)

    assert d.facture()["client_nom"] == avant["client_nom"] != "Nouveau nom"


def test_chacun_ses_factures(d: DossierTerrain, creer_compte) -> None:
    d.facturee()
    autre = creer_compte(Role.CLIENT)

    def liste(compte, **params) -> list[str]:
        reponse = d.http.get("/api/v1/factures", params=params, headers=compte.headers)
        return [f["numero"] for f in reponse.json()]

    assert d.http.get(f"{d.base}/facture", headers=autre.headers).status_code == 404
    assert liste(autre) == []
    assert len(liste(d.cliente)) == len(liste(d.operateur)) == 1
    assert d.http.get(f"{d.base}/facture", headers=d.premier.headers).status_code == 403


def test_facture_en_retard(d: DossierTerrain, plus_tard) -> None:
    d.facturee()

    def numeros(statut: str) -> int:
        url = f"/api/v1/factures?statut={statut}"
        return len(d.http.get(url, headers=d.operateur.headers).json())

    assert (numeros("emise"), numeros("en_retard"), numeros("payee")) == (1, 0, 0)
    plus_tard(days=4)
    assert d.facture()["statut"] == "en_retard"
    assert (numeros("emise"), numeros("en_retard")) == (0, 1)
    d.payer(36_000, objet="solde")
    assert (numeros("en_retard"), numeros("payee")) == (0, 1)


def test_facture_deja_payee_a_lemission(d: DossierTerrain) -> None:
    d.validee()
    assert d.payer(36_000).status_code == 201  # encore un acompte avant la facture

    facture = d.facturer().json()

    assert (facture["statut"], facture["reste_a_payer"]) == ("payee", 0)
    assert d.demande()["statut"] == "CLOTUREE"


def test_le_solde_suit_la_facture(d: DossierTerrain) -> None:
    d.validee()
    assert code(d.payer(1_000, objet="solde")) == (409, "solde_non_attendu")
    d.facturer()
    assert code(d.payer(1_000)) == (409, "acompte_non_attendu")

    assert code(d.payer(36_001, objet="solde")) == (409, "montant_excessif")
    d.payer(30_000, objet="solde")
    assert d.demande()["statut"] == "FACTUREE"
    d.payer(6_000, objet="solde")

    assert d.demande()["statut"] == "CLOTUREE"
    assert code(d.payer(1, objet="solde")) == (409, "solde_non_attendu")


@pytest.mark.parametrize(
    "operation",
    [
        update(Facture).values(montant=1),
        update(Facture).values(numero="F-0000-000000"),
        delete(Facture),
        # CASCADE : sans lui, les relances qui la citent suffiraient à bloquer.
        text("TRUNCATE facture CASCADE"),
    ],
    ids=["montant", "numéro", "suppression", "vidage"],
)
def test_la_base_protege_les_factures(d: DossierTerrain, db_session, operation) -> None:
    d.facturee()

    with pytest.raises(DBAPIError, match="ni modifiée ni supprimée"):
        db_session.execute(operation)


# Remboursements et corrections


def test_rien_a_rembourser_sur_un_dossier_en_cours(d: DossierTerrain) -> None:
    d.acceptee()

    assert code(d.payer(1_000, objet="remboursement")) == (409, "remboursement_excessif")


def test_corriger_un_versement_mal_saisi(d: DossierTerrain) -> None:
    d.accord()
    faux = d.payer(2_400, "WAVE-9").json()["id"]
    assert d.demande()["statut"] == "DEVIS_ENVOYE"

    reponse = d.corriger(faux)

    assert reponse.status_code == 200
    assert (reponse.json()["statut"], reponse.json()["annulation_motif"]) == (
        "annule",
        "Montant mal saisi",
    )
    assert d.corriger(faux).status_code == 200  # renvoi
    assert paiements(d, d.cliente) == []
    # La référence se libère, pour saisir le bon montant.
    assert d.payer(24_000, "WAVE-9").status_code == 201
    assert d.demande()["statut"] == "ACCEPTEE"
    assert [p["statut"] for p in paiements(d)] == ["annule", "confirme"]


def test_un_dossier_cloture_a_tort_se_rouvre(d: DossierTerrain) -> None:
    d.facturee()
    solde = d.payer(36_000, objet="solde").json()["id"]
    assert d.demande()["statut"] == "CLOTUREE"

    d.corriger(solde, "Virement rejeté")

    assert d.demande()["statut"] == "FACTUREE"
    derniere = d.journal()[-1]
    assert (derniere["motif"], derniere["auteur_id"]) == (
        "Virement rejeté",
        str(d.admin.utilisateur.id),
    )
    assert (d.facture()["statut"], d.facture()["reste_a_payer"]) == ("emise", 36_000)
    assert d.facture()["payee_le"] is None
    d.payer(36_000, objet="solde")
    assert d.demande()["statut"] == "CLOTUREE"


def test_corriger_un_paiement_au_reparateur(d: DossierTerrain) -> None:
    d.validee()
    faux = d.verser("main_oeuvre", 30_000).json()["id"]

    d.corriger(faux)

    assert d.finances()["reparateurs"][0]["reste"] == 42_000
    assert d.mes_paiements()["paiements"] == []
    assert d.verser("main_oeuvre", 30_000).status_code == 201


def test_un_versement_rembourse_ne_sannule_pas(d: DossierTerrain) -> None:
    d.acceptee()
    [acompte] = paiements(d)
    d.annuler()
    remboursement = d.payer(24_000, objet="remboursement").json()["id"]

    assert code(d.corriger(acompte["id"])) == (409, "remboursement_a_annuler")
    d.corriger(remboursement)
    assert d.corriger(acompte["id"]).status_code == 200


def test_paiement_dun_autre_dossier(d: DossierTerrain, creer_demande) -> None:
    d.accord()
    paiement = d.payer(1_000).json()["id"]
    autre = creer_demande(d.cliente)["id"]

    url = f"/api/v1/demandes/{autre}/paiements/{paiement}/annuler"
    reponse = d.http.post(url, json={"motif": "x"}, headers=d.admin.headers)

    assert code(reponse) == (404, "paiement_introuvable")


# Crédit du client (RG11, RG12)


def nouvelle_demande(d: DossierTerrain, compte=None):
    corps = {
        "cle_envoi": str(uuid.uuid4()),
        "categorie": "plomberie",
        "description": "Fuite sous l'évier",
    }
    return d.http.post("/api/v1/demandes", json=corps, headers=(compte or d.cliente).headers)


def test_les_impayes_bloquent_les_nouvelles_demandes(
    d: DossierTerrain, plus_tard, creer_compte
) -> None:
    cle = str(uuid.uuid4())
    corps = {"cle_envoi": cle, "categorie": "plomberie", "description": "Avant le retard"}
    ancienne = d.http.post("/api/v1/demandes", json=corps, headers=d.cliente.headers)
    d.facturee()

    plus_tard(days=14)
    assert nouvelle_demande(d).status_code == 201
    plus_tard(days=15, minutes=1)
    assert code(nouvelle_demande(d)) == (409, "impayes_bloquants")
    # Un renvoi d'une demande déjà reçue passe toujours.
    renvoi = d.http.post("/api/v1/demandes", json=corps, headers=d.cliente.headers)
    assert (renvoi.status_code, renvoi.json()["id"]) == (200, ancienne.json()["id"])
    assert nouvelle_demande(d, creer_compte(Role.CLIENT)).status_code == 201

    d.payer(36_000, objet="solde")
    assert nouvelle_demande(d).status_code == 201


def test_le_delai_de_blocage_est_un_parametre(d: DossierTerrain, plus_tard) -> None:
    d.facturee()
    d.regler("blocage_impaye_jours", 30)

    plus_tard(days=20)

    assert nouvelle_demande(d).status_code == 201


def entreprise_id(d: DossierTerrain) -> str:
    return d.demande()["entreprise_id"]


def plafonner(d: DossierTerrain, plafond: int) -> None:
    url = f"/api/v1/admin/entreprises/{entreprise_id(d)}"
    reponse = d.http.patch(url, json={"plafond_encours": plafond}, headers=d.admin.headers)
    assert reponse.status_code == 200, reponse.text


def encours(d: DossierTerrain) -> dict:
    url = f"/api/v1/entreprises/{entreprise_id(d)}/encours"
    return d.http.get(url, headers=d.operateur.headers).json()


def test_plafond_dencours_a_laccord(d: DossierTerrain) -> None:
    devis = d.avec_devis(60_000)  # 36 000 F resteront dus après l'acompte
    plafonner(d, 35_999)

    refus = d.repondre(devis["id"], "accepter")

    assert code(refus) == (409, "plafond_encours_depasse")
    assert d.devis()[0]["statut"] == "envoye"
    plafonner(d, 36_000)
    assert d.repondre(devis["id"], "accepter").status_code == 200
    assert d.repondre(devis["id"], "accepter").status_code == 200  # renvoi


def test_lencours_suit_les_paiements(d: DossierTerrain) -> None:
    assert encours(d)["encours"] == 0
    d.accord(60_000)
    assert encours(d)["encours"] == 36_000  # l'acompte attendu est supposé versé
    d.payer(10_000)
    assert encours(d)["encours"] == 36_000
    d.payer(20_000)
    assert encours(d)["encours"] == 30_000
    d.payer(30_000)
    assert encours(d) == {
        "entreprise_id": entreprise_id(d),
        "encours": 0,
        "plafond_encours": 300_000,
        "nouvelles_demandes_bloquees": False,
    }


def test_le_plafond_sapplique_a_lensemble_des_dossiers(d: DossierTerrain, creer_demande) -> None:
    d.accord(60_000)
    plafonner(d, 60_000)
    # Un second dossier de la même cliente.
    d.id = creer_demande(d.cliente)["id"]
    d.base = f"/api/v1/demandes/{d.id}"
    devis = d.avec_devis(60_000)

    assert code(d.repondre(devis["id"], "accepter")) == (409, "plafond_encours_depasse")


def test_le_plafond_sapplique_a_un_complement(d: DossierTerrain) -> None:
    mission = d.en_cours()
    plafonner(d, 40_000)
    offre = d.complement(mission).json()["complements"][0]["offre_id"]
    devis = d.envoyer_devis(offre, 15_000, objet="Pièce en plus").json()

    assert code(d.repondre(devis["id"], "accepter")) == (409, "plafond_encours_depasse")
    assert d.repondre(devis["id"], "refuser").status_code == 200
