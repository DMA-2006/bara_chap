"""Saisie de l'acompte (RG6, T04) et retrait d'un devis (T23).

Les autres paiements sont testés dans test_argent.py.
"""

import uuid

import pytest
from sqlalchemy.exc import IntegrityError

from app.modules.comptes.models import Role
from app.modules.paiements.models import Moyen, Objet, Paiement, Sens
from tests.terrain import DossierTerrain


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def paiements(d: DossierTerrain, compte=None) -> list[dict]:
    reponse = d.http.get(f"{d.base}/paiements", headers=(compte or d.admin).headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def annuler(d: DossierTerrain):
    return d.http.post(f"{d.base}/annuler", headers=d.cliente.headers)


def retirer(d: DossierTerrain, devis_id: str, motif: str | None = "Erreur de saisie"):
    corps = {"motif": motif} if motif else {}
    return d.http.post(
        f"{d.base}/devis/{devis_id}/retirer", json=corps, headers=d.operateur.headers
    )


def test_acompte_recu(d: DossierTerrain) -> None:
    devis = d.accord()

    reponse = d.payer(devis["acompte"], "wave-001", frais=240)

    assert reponse.status_code == 201
    assert reponse.json()["reference_externe"] == "WAVE-001"
    assert (reponse.json()["sens"], reponse.json()["frais"]) == ("entrant", 240)
    assert d.demande()["statut"] == "ACCEPTEE"
    derniere = d.journal()[-1]
    assert (derniere["nouveau_statut"], derniere["motif"]) == ("ACCEPTEE", "Acompte reçu")
    assert derniere["auteur_id"] == str(d.admin.utilisateur.id)


def test_acompte_en_deux_fois(d: DossierTerrain) -> None:
    d.accord()

    d.payer(10_000)
    assert d.demande()["statut"] == "DEVIS_ENVOYE"
    d.payer(14_000)

    assert d.demande()["statut"] == "ACCEPTEE"
    assert [p["montant"] for p in paiements(d)] == [10_000, 14_000]


def test_le_meme_paiement_nest_saisi_quune_fois(d: DossierTerrain) -> None:
    d.accord()
    premier = d.payer(10_000, "RECU-17")

    repete = d.payer(10_000, " recu-17 ")

    assert (premier.status_code, repete.status_code) == (201, 200)
    assert repete.json() == premier.json()
    assert len(paiements(d)) == 1
    autre_montant = d.payer(12_000, "RECU-17")
    assert autre_montant.json()["code"] == "reference_deja_utilisee"


def test_une_reference_ne_sert_pas_sur_deux_dossiers(d: DossierTerrain, creer_demande) -> None:
    d.accord()
    d.payer(10_000, "RECU-17")
    autre = creer_demande(d.cliente)["id"]
    corps = {"objet": "acompte", "montant": 10_000, "moyen": "wave", "reference_externe": "RECU-17"}

    reponse = d.http.post(
        f"/api/v1/demandes/{autre}/paiements", json=corps, headers=d.admin.headers
    )

    assert (reponse.status_code, reponse.json()["code"]) == (409, "reference_deja_utilisee")


@pytest.mark.parametrize("etape", ["nouvelle", "devis sans réponse"])
def test_acompte_non_attendu(d: DossierTerrain, etape: str) -> None:
    if etape == "devis sans réponse":
        d.avec_devis()

    reponse = d.payer(1_000)

    assert (reponse.status_code, reponse.json()["code"]) == (409, "acompte_non_attendu")


def test_dautres_acomptes_apres_laccord(d: DossierTerrain) -> None:
    d.acceptee(60_000)

    assert d.payer(36_000).status_code == 201

    assert d.demande()["statut"] == "ACCEPTEE"
    assert d.payer(1).json()["code"] == "montant_excessif"


def test_pas_plus_que_le_prix(d: DossierTerrain) -> None:
    d.accord(60_000)

    assert d.payer(60_001).json()["code"] == "montant_excessif"
    assert d.payer(60_000).status_code == 201


@pytest.mark.parametrize(
    "changement",
    [
        {"montant": 0},
        {"montant": 100.5},
        {"objet": "pourboire"},
        {"objet": "materiaux"},
        {"objet": "main_oeuvre"},
        {"reparateur_id": "00000000-0000-0000-0000-000000000000"},
        {"moyen": "bitcoin"},
        {"reference_externe": "a"},
        {"frais": -1},
        {"statut": "confirme"},
    ],
)
def test_saisie_invalide(d: DossierTerrain, changement) -> None:
    d.accord()
    corps = {
        "objet": "acompte",
        "montant": 1000,
        "moyen": "especes",
        "reference_externe": "RECU-1",
        **changement,
    }

    reponse = d.http.post(f"{d.base}/paiements", json=corps, headers=d.admin.headers)

    assert reponse.status_code == 422


def test_le_client_voit_ses_versements_sans_les_frais(d: DossierTerrain, creer_compte) -> None:
    d.accord()
    d.payer(10_000, frais=300)

    [vue] = paiements(d, d.cliente)

    assert set(vue) == {"id", "objet", "montant", "moyen", "reference_externe", "cree_le"}
    intrus = creer_compte(Role.CLIENT)
    assert d.http.get(f"{d.base}/paiements", headers=intrus.headers).status_code == 404


def test_sans_acompte_demande_laccord_suffit(d: DossierTerrain) -> None:
    d.regler("acompte_taux", 0)
    d.prendre_en_charge()
    devis = d.envoyer_devis(d.offre_chiffree(materiaux=0), 60_000).json()
    assert devis["acompte"] == 0

    d.repondre(devis["id"], "accepter")

    assert d.demande()["statut"] == "ACCEPTEE"


def test_le_personnel_voit_quun_acompte_est_attendu(d: DossierTerrain) -> None:
    devis = d.avec_devis()
    assert d.demande()["accord_client_le"] is None

    d.repondre(devis["id"], "accepter")

    liste = d.http.get("/api/v1/demandes", headers=d.operateur.headers).json()
    assert d.demande()["accord_client_le"] == liste[0]["accord_client_le"] is not None
    vue_client = d.http.get(d.base, headers=d.cliente.headers).json()
    assert "accord_client_le" not in vue_client


def test_la_base_refuse_un_acompte_sortant(d: DossierTerrain, db_session) -> None:
    db_session.add(
        Paiement(
            demande_id=uuid.UUID(d.id),
            sens=Sens.SORTANT,
            objet=Objet.ACOMPTE,
            montant=1,
            moyen=Moyen.WAVE,
            reference_externe="X-1",
            enregistre_par=d.admin.utilisateur.id,
        )
    )

    with pytest.raises(IntegrityError, match="ck_paiement_sens_coherent"):
        db_session.commit()


def test_retrait_dun_devis_errone(d: DossierTerrain) -> None:
    devis = d.avec_devis(600_000)

    reponse = retirer(d, devis["id"])

    assert reponse.status_code == 200
    assert (reponse.json()["statut"], reponse.json()["retrait_motif"]) == (
        "retire",
        "Erreur de saisie",
    )
    assert reponse.json()["retire_par"] == str(d.operateur.utilisateur.id)
    assert d.demande()["statut"] == "EN_QUALIFICATION"
    assert d.offres()[0]["statut"] == "proposee"
    assert d.journal()[-1]["motif"] == "Erreur de saisie"
    assert d.repondre(devis["id"], "accepter").json()["code"] == "devis_clos"
    assert retirer(d, devis["id"]).status_code == 200  # renvoi

    corrige = d.envoyer_devis(devis["offre_id"], 60_000)
    assert corrige.status_code == 201
    assert [(v["statut"], v["prix_client"]) for v in d.devis(d.cliente)] == [
        ("retire", 600_000),
        ("envoye", 60_000),
    ]


def test_le_retrait_demande_un_motif(d: DossierTerrain) -> None:
    devis = d.avec_devis()

    assert retirer(d, devis["id"], motif=None).status_code == 422


@pytest.mark.parametrize(
    ("reponse_client", "code"),
    [("accepter", "devis_clos"), ("refuser", "devis_clos"), ("expirer", "devis_expire")],
)
def test_pas_de_retrait_apres_la_reponse(d: DossierTerrain, reponse_client, code) -> None:
    devis = d.avec_devis()
    if reponse_client == "expirer":
        d.faire_expirer(devis["id"])
    else:
        d.repondre(devis["id"], reponse_client)

    reponse = retirer(d, devis["id"])

    assert (reponse.status_code, reponse.json()["code"]) == (409, code)
