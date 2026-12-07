"""Diagnostic payant : payé avant la visite, déduit du devis, dû même s'il est refusé."""

import uuid
from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.horloge import maintenant
from app.modules.comptes.models import Role
from app.modules.diagnostics.models import Diagnostic
from tests.terrain import DossierTerrain, creneau

PRIX, PART = 5_000, 3_000


class Visite:
    """Les actions du diagnostic sur le dossier de terrain."""

    def __init__(self, d: DossierTerrain) -> None:
        self.d = d
        self.id = None

    def url(self, action: str = "") -> str:
        base = f"{self.d.base}/diagnostics"
        return f"{base}/{self.id}/{action}" if action else base

    def proposer(self, compte=None):
        reponse = self.d.http.post(self.url(), headers=(compte or self.d.operateur).headers)
        if reponse.status_code in (200, 201):
            self.id = reponse.json()["id"]
        return reponse

    def agir(self, action: str, compte=None, **corps):
        return self.d.http.post(
            self.url(action), json=corps or None, headers=(compte or self.d.operateur).headers
        )

    def accepter(self):
        return self.agir("accepter", self.d.cliente)

    def planifier(self, reparateur=None, **champs):
        reparateur = reparateur or self.d.premier
        corps = {"reparateur_id": str(reparateur.utilisateur.id), **creneau(), **champs}
        return self.agir("planifier", **corps)

    def vue(self, compte=None) -> dict:
        reponse = self.d.http.get(self.url(), headers=(compte or self.d.cliente).headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()[-1]

    def commencer(self) -> None:
        """Recule le début du créneau : le test n'attend pas le rendez-vous."""
        self.d.db.execute(
            update(Diagnostic)
            .where(Diagnostic.id == uuid.UUID(self.id))
            .values(creneau_debut=maintenant() - timedelta(minutes=1))
        )
        self.d.db.commit()

    def realiser(self, compte=None):
        compte = compte or self.d.premier
        url = f"/api/v1/moi/diagnostics/{self.id}/realiser"
        return self.d.http.post(url, headers=compte.headers)

    def mes_visites(self, compte=None) -> list[dict]:
        headers = (compte or self.d.premier).headers
        return self.d.http.get("/api/v1/moi/diagnostics", headers=headers).json()

    # Raccourcis

    def payee(self) -> None:
        """Diagnostic proposé, accepté et payé, le premier réparateur consulté."""
        self.d.regler("diagnostic_prix_client", PRIX)
        self.d.regler("diagnostic_part_reparateur", PART)
        self.d.prendre_en_charge()
        assert self.proposer().status_code == 201
        assert self.accepter().status_code == 200
        assert self.d.payer(PRIX).status_code == 201
        assert self.d.consulter(self.d.premier).status_code == 201
        self.d.donner_photo(self.d.premier)
        assert self.d.localiser().status_code == 200

    def faite(self) -> None:
        self.payee()
        assert self.planifier().status_code == 200
        self.commencer()
        assert self.realiser().status_code == 200

    def devis(self, prix_client: int = 60_000, reparateur=None) -> dict:
        reparateur = reparateur or self.d.premier
        offre = self.d.offre_chiffree(reparateur)
        reponse = self.d.envoyer_devis(offre, prix_client)
        assert reponse.status_code == 201, reponse.text
        return reponse.json()


@pytest.fixture
def visite(terrain: DossierTerrain) -> Visite:
    return Visite(terrain)


def solde_de(visite: Visite, reparateur) -> dict:
    identifiant = str(reparateur.utilisateur.id)
    reparateurs = visite.d.finances()["reparateurs"]
    return next(r for r in reparateurs if r["reparateur_id"] == identifiant)


# Proposer et accepter


@pytest.mark.parametrize(
    ("prix", "part"), [(0, 0), (PRIX, 0), (0, PART), (PRIX, PRIX), (PART, PRIX)]
)
def test_sans_montants_coherents_aucun_diagnostic(visite: Visite, prix: int, part: int) -> None:
    visite.d.regler("diagnostic_prix_client", prix)
    visite.d.regler("diagnostic_part_reparateur", part)
    visite.d.prendre_en_charge()

    assert visite.proposer().json()["code"] == "diagnostic_non_configure"


def test_le_diagnostic_se_propose_pendant_la_qualification(visite: Visite) -> None:
    visite.d.regler("diagnostic_prix_client", PRIX)
    visite.d.regler("diagnostic_part_reparateur", PART)

    assert visite.proposer().json()["code"] == "transition_interdite"
    visite.d.prendre_en_charge()
    assert visite.proposer().status_code == 201
    assert visite.proposer().status_code == 200  # renvoi

    vue = visite.vue()
    assert (vue["statut"], vue["prix_client"], vue["paye"]) == ("propose", PRIX, False)
    assert "part_reparateur" not in vue
    assert visite.vue(visite.d.operateur)["part_reparateur"] == PART


def test_changer_les_parametres_ne_change_pas_un_diagnostic_propose(visite: Visite) -> None:
    visite.payee()
    visite.d.regler("diagnostic_prix_client", 9_000)

    assert visite.vue()["prix_client"] == PRIX


def test_un_client_qui_refuse_ne_doit_rien(visite: Visite) -> None:
    visite.d.regler("diagnostic_prix_client", PRIX)
    visite.d.regler("diagnostic_part_reparateur", PART)
    visite.d.prendre_en_charge()
    visite.proposer()

    assert visite.agir("refuser", visite.d.cliente).json()["statut"] == "refuse"
    assert visite.accepter().json()["code"] == "diagnostic_clos"
    assert visite.d.finances()["client"]["du"] == 0
    assert visite.d.payer(PRIX).json()["code"] == "acompte_non_attendu"
    visite.devis()  # le dossier continue sans visite


def test_une_autre_entreprise_ne_repond_pas(visite: Visite, creer_compte) -> None:
    visite.payee()
    intrus = creer_compte(Role.CLIENT)

    assert visite.agir("accepter", intrus).status_code == 404
    assert visite.d.http.get(visite.url(), headers=intrus.headers).status_code == 404


# Programmer et faire la visite


def test_la_visite_attend_le_paiement(visite: Visite) -> None:
    visite.d.regler("diagnostic_prix_client", PRIX)
    visite.d.regler("diagnostic_part_reparateur", PART)
    visite.d.prendre_en_charge()
    visite.proposer()

    assert visite.planifier().json()["code"] == "transition_interdite"
    visite.accepter()
    assert visite.planifier().json()["code"] == "diagnostic_impaye"
    assert visite.d.payer(PRIX + 1).json()["code"] == "montant_excessif"
    assert visite.d.payer(PRIX - 1).status_code == 201
    assert visite.planifier().json()["code"] == "diagnostic_impaye"
    assert visite.d.payer(1).status_code == 201
    assert visite.vue()["paye"] is True
    assert visite.planifier().json()["code"] == "reparateur_non_consulte"


def test_programmer_demande_une_photo_et_un_lieu(visite: Visite) -> None:
    visite.d.regler("diagnostic_prix_client", PRIX)
    visite.d.regler("diagnostic_part_reparateur", PART)
    visite.d.prendre_en_charge()
    visite.proposer()
    visite.accepter()
    visite.d.payer(PRIX)
    visite.d.consulter(visite.d.premier)

    assert visite.planifier().json()["code"] == "photo_manquante"
    visite.d.donner_photo(visite.d.premier)
    assert visite.planifier().json()["code"] == "localisation_manquante"
    visite.d.localiser()
    assert visite.planifier(**creneau(-5)).json()["code"] == "creneau_passe"
    assert visite.planifier().status_code == 200


def test_le_reparateur_voit_le_lieu_le_temps_de_la_visite(visite: Visite) -> None:
    visite.payee()
    assert visite.mes_visites() == []

    visite.planifier()
    mienne = visite.mes_visites()[0]
    assert mienne["lieu"]["contact_nom"] == "Madame Zadi"
    assert mienne["montant_visite"] == PART
    assert "prix_client" not in mienne
    assert visite.mes_visites(visite.d.second) == []
    photo = visite.d.http.get(visite.url("photo-reparateur"), headers=visite.d.cliente.headers)
    assert photo.status_code == 200

    assert visite.realiser().json()["code"] == "visite_pas_commencee"
    visite.commencer()
    assert visite.realiser(visite.d.second).status_code == 404
    assert visite.realiser().json()["lieu"] is None
    assert visite.realiser().status_code == 200  # renvoi
    assert visite.agir("annuler", motif="Trop tard").json()["code"] == "transition_interdite"


def test_le_personnel_constate_aussi_la_visite(visite: Visite) -> None:
    visite.payee()
    visite.planifier()
    visite.commencer()

    assert visite.agir("realiser").json()["statut"] == "realise"


def test_un_reparateur_qui_renonce_libere_la_visite(visite: Visite) -> None:
    visite.payee()
    visite.planifier()
    offre = visite.d.offres()[0]["id"]
    url = f"/api/v1/moi/offres/{offre}/decliner"
    assert visite.d.http.post(url, headers=visite.d.premier.headers).status_code == 200

    vue = visite.vue()
    assert (vue["statut"], vue["reparateur_nom"], vue["creneau_debut"]) == ("accepte", None, None)
    assert vue["paye"] is True
    assert visite.mes_visites() == []


def test_annuler_la_visite_rend_la_somme_a_rembourser(visite: Visite) -> None:
    visite.payee()
    visite.planifier()

    assert visite.agir("annuler", motif="Aucun réparateur libre").status_code == 200
    client = visite.d.finances()["client"]
    assert (client["du"], client["trop_percu"]) == (0, PRIX)
    assert visite.d.payer(PRIX, objet="remboursement").status_code == 201


def test_aucun_devis_tant_que_la_visite_attend(visite: Visite) -> None:
    visite.payee()
    offre = visite.d.offre_chiffree()

    assert visite.d.envoyer_devis(offre, 60_000).json()["code"] == "diagnostic_en_attente"
    visite.planifier()
    assert visite.d.envoyer_devis(offre, 60_000).json()["code"] == "diagnostic_en_attente"
    visite.commencer()
    visite.realiser()
    assert visite.d.envoyer_devis(offre, 60_000).status_code == 201


# Déduction du devis


def test_le_diagnostic_se_deduit_du_devis_accepte(visite: Visite) -> None:
    visite.faite()
    devis = visite.devis(60_000)
    assert devis["cout_visite"] == 0  # même réparateur : comprise
    assert visite.d.repondre(devis["id"], "accepter").status_code == 200

    client = visite.d.finances()["client"]
    assert (client["du"], client["encaisse"], client["reste"]) == (60_000, PRIX, 60_000 - PRIX)
    reste_de_lacompte = devis["acompte"] - PRIX
    assert visite.d.demande()["statut"] == "DEVIS_ENVOYE"
    assert visite.d.payer(reste_de_lacompte).status_code == 201
    assert visite.d.demande()["statut"] == "ACCEPTEE"


def test_un_acompte_couvert_par_le_diagnostic_n_attend_rien(visite: Visite) -> None:
    visite.d.regler("acompte_taux", 50)  # 5 % de 60 000 F, moins que le diagnostic
    visite.faite()
    offre = visite.d.offre_chiffree(materiaux=0)
    devis = visite.d.envoyer_devis(offre, 60_000).json()

    visite.d.repondre(devis["id"], "accepter")

    assert visite.d.demande()["statut"] == "ACCEPTEE"


def test_la_visite_est_comprise_pour_le_reparateur_des_travaux(visite: Visite) -> None:
    visite.faite()
    devis = visite.devis(60_000)
    assert solde_de(visite, visite.d.premier)["du"] == 0
    visite.d.repondre(devis["id"], "accepter")
    visite.d.payer(devis["acompte"] - PRIX)
    assert visite.d.affecter().status_code == 201

    assert solde_de(visite, visite.d.premier)["du"] == 42_000
    assert visite.d.a_payer() == []


def test_la_visite_se_paie_quand_le_devis_est_refuse(visite: Visite) -> None:
    visite.faite()
    devis = visite.devis()
    visite.d.repondre(devis["id"], "refuser")

    client = visite.d.finances()["client"]
    assert (client["du"], client["reste"], client["trop_percu"]) == (PRIX, 0, 0)
    assert solde_de(visite, visite.d.premier)["main_oeuvre_exigible"] == PART
    assert visite.d.finances()["marge"] == PRIX - PART
    ligne = visite.d.a_payer()[0]
    assert (ligne["montant"], ligne["en_retard"]) == (PART, False)
    assert visite.d.mes_paiements()["a_recevoir"][0]["reste"] == PART

    assert visite.d.verser("main_oeuvre", PART + 1).json()["code"] == "montant_non_du"
    assert visite.d.verser("main_oeuvre", PART).status_code == 201
    assert visite.d.a_payer() == []


def test_une_visite_deja_payee_se_deduit_si_les_travaux_reviennent(visite: Visite) -> None:
    visite.faite()
    devis = visite.devis()
    visite.d.repondre(devis["id"], "refuser")
    visite.d.verser("main_oeuvre", PART)
    assert visite.d.relancer().status_code == 200
    solde = solde_de(visite, visite.d.premier)
    assert (solde["reste"], solde["trop_verse"]) == (0, 0)
    nouveau = visite.d.envoyer_devis(devis["offre_id"], 55_000).json()
    visite.d.repondre(nouveau["id"], "accepter")
    visite.d.payer(nouveau["acompte"] - PRIX)
    visite.d.affecter()

    solde = solde_de(visite, visite.d.premier)
    assert (solde["du"], solde["paye"], solde["reste"]) == (42_000, PART, 42_000 - PART)


def test_un_autre_reparateur_la_visite_se_paie_en_plus(visite: Visite) -> None:
    visite.faite()
    offre = visite.d.offre_chiffree(visite.d.second)
    url = f"{visite.d.base}/devis/simulation?offre_id={offre}"
    simulation = visite.d.http.get(url, headers=visite.d.operateur.headers).json()
    assert (simulation["cout_visite"], simulation["cout_total"]) == (PART, 42_000 + PART)

    devis = visite.d.envoyer_devis(offre, 70_000).json()
    assert devis["cout_visite"] == PART
    assert devis["marge"] == 70_000 - 42_000 - PART - devis["frais"]
    visite.d.repondre(devis["id"], "accepter")

    assert solde_de(visite, visite.d.premier)["main_oeuvre_exigible"] == PART
    assert [ligne["montant"] for ligne in visite.d.a_payer()] == [PART]
    assert visite.d.finances()["marge"] == 70_000 - PART


def test_la_marge_minimale_compte_la_visite(visite: Visite) -> None:
    visite.faite()
    offre = visite.d.offre_chiffree(visite.d.second)
    url = f"{visite.d.base}/devis/simulation?offre_id={offre}"
    minimum = visite.d.http.get(url, headers=visite.d.operateur.headers).json()["prix_minimum"]

    refus = visite.d.envoyer_devis(offre, minimum - 1)

    assert refus.json()["code"] == "marge_insuffisante"


# Annulations


def test_le_client_qui_annule_apres_la_visite_la_doit(visite: Visite) -> None:
    visite.faite()

    assert visite.d.annuler().status_code == 200

    assert visite.d.annulation()["montant_retenu"] == PRIX
    client = visite.d.finances()["client"]
    assert (client["du"], client["trop_percu"]) == (PRIX, 0)
    assert solde_de(visite, visite.d.premier)["main_oeuvre_exigible"] == PART


def test_barachap_qui_annule_apres_la_visite_doit_preciser(visite: Visite) -> None:
    visite.faite()

    refus = visite.d.annuler(visite.d.operateur)
    assert refus.json()["code"] == "initiative_obligatoire"
    assert visite.d.annuler(visite.d.operateur, a_la_demande_du_client=False).status_code == 200

    client = visite.d.finances()["client"]
    assert (client["du"], client["trop_percu"]) == (0, PRIX)
    assert solde_de(visite, visite.d.premier)["main_oeuvre_exigible"] == PART
    # Un administrateur peut décider de retenir la visite, pas davantage.
    assert visite.d.ajuster(PRIX + 1).json()["code"] == "retenue_excessive"
    assert visite.d.ajuster(PRIX).status_code == 200


def test_annuler_avant_la_visite_est_gratuit(visite: Visite) -> None:
    visite.payee()
    visite.planifier()

    assert visite.d.annuler().status_code == 200

    assert visite.vue()["statut"] == "annule"
    client = visite.d.finances()["client"]
    assert (client["du"], client["trop_percu"]) == (0, PRIX)
    assert visite.mes_visites()[0]["lieu"] is None
    assert visite.d.a_payer() == []
