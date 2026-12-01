"""Envoi du devis, réponse du client, expiration et relance."""

import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.modules.comptes.models import Role
from app.modules.devis import service
from app.modules.devis.models import Devis, StatutDevis
from app.modules.offres.models import Offre, StatutOffre
from app.modules.parametres import service as parametres
from app.modules.parametres.models import Parametre
from tests.prix import DossierPrix


@pytest.fixture
def d(dossier_prix: DossierPrix) -> DossierPrix:
    return dossier_prix


def statuts_des_offres(d: DossierPrix) -> list[str]:
    return [offre["statut"] for offre in d.offres()]


def journal(d: DossierPrix) -> list[dict]:
    return d.http.get(f"{d.base}/journal", headers=d.operateur.headers).json()


def annuler(d: DossierPrix):
    return d.http.post(f"{d.base}/annuler", headers=d.cliente.headers)


def test_simulation(d: DossierPrix) -> None:
    d.prendre_en_charge()
    offre_id = d.offre_chiffree()
    url = f"{d.base}/devis/simulation"

    sans_prix = d.http.get(url, params={"offre_id": offre_id}, headers=d.operateur.headers).json()
    avec_prix = d.http.get(
        url, params={"offre_id": offre_id, "prix_client": 60_000}, headers=d.operateur.headers
    ).json()

    assert sans_prix["cout_total"] == 42_000
    assert sans_prix["prix_minimum"] == 54_546
    assert (sans_prix["prix_cible_bas"], sans_prix["prix_cible_haut"]) == (58_334, 73_684)
    assert sans_prix["marge"] is None
    assert (avec_prix["acompte"], avec_prix["frais"], avec_prix["marge"]) == (24_000, 1800, 16_200)
    assert (avec_prix["respecte_le_minimum"], avec_prix["dans_la_cible"]) == (True, True)
    assert d.devis() == []  # rien n'a été envoyé


def test_devis_envoye(d: DossierPrix) -> None:
    devis = d.avec_devis(60_000)

    assert (devis["statut"], devis["type"]) == ("envoye", "initial")
    assert (devis["prix_client"], devis["acompte"]) == (60_000, 24_000)
    assert (devis["cout_main_oeuvre"], devis["cout_materiaux"]) == (30_000, 12_000)
    assert (devis["frais"], devis["marge"], devis["taux_marge"]) == (1800, 16_200, 270)
    assert devis["derogation_motif"] is None
    assert devis["mention"] == "Sous réserve de diagnostic sur place"
    duree = datetime.fromisoformat(devis["expire_le"]) - datetime.fromisoformat(devis["cree_le"])
    assert duree == timedelta(hours=48)
    assert d.demande()["statut"] == "DEVIS_ENVOYE"
    assert statuts_des_offres(d) == ["retenue"]


def test_pas_de_devis_sans_prix_du_reparateur(d: DossierPrix) -> None:
    d.prendre_en_charge()
    offre_id = d.consulter(d.premier).json()["id"]

    reponse = d.envoyer_devis(offre_id, 60_000)

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "offre_non_disponible"
    assert d.demande()["statut"] == "EN_QUALIFICATION"


def test_pas_de_devis_avec_loffre_dun_autre_dossier(d: DossierPrix) -> None:
    d.prendre_en_charge()

    assert d.envoyer_devis(str(uuid.uuid4()), 60_000).status_code == 404


def test_pas_de_devis_si_le_reparateur_est_suspendu(d: DossierPrix) -> None:
    d.prendre_en_charge()
    offre_id = d.offre_chiffree()
    url = f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/suspendre"
    d.http.post(url, headers=d.admin.headers)

    reponse = d.envoyer_devis(offre_id, 60_000)

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "reparateur_non_valide"


def test_marge_minimale(d: DossierPrix) -> None:
    d.prendre_en_charge()
    offre_id = d.offre_chiffree()

    refus = d.envoyer_devis(offre_id, 54_545)
    assert refus.status_code == 409
    assert refus.json()["code"] == "marge_insuffisante"
    assert "54546" in refus.json()["detail"]
    assert statuts_des_offres(d) == ["proposee"]

    assert d.envoyer_devis(offre_id, 54_546).status_code == 201


@pytest.mark.parametrize(
    ("qui", "motif", "statut", "code"),
    [
        ("operateur", None, 409, "marge_insuffisante"),
        ("operateur", "Geste commercial", 403, "derogation_reservee_admin"),
        ("admin", None, 409, "marge_insuffisante"),
    ],
)
def test_derogation_refusee(d: DossierPrix, qui, motif, statut, code) -> None:
    d.prendre_en_charge()
    champs = {"derogation_motif": motif} if motif else {}

    reponse = d.envoyer_devis(d.offre_chiffree(), 45_000, getattr(d, qui), **champs)

    assert (reponse.status_code, reponse.json()["code"]) == (statut, code)
    assert d.devis() == []


def test_derogation_de_ladministrateur(d: DossierPrix) -> None:
    d.prendre_en_charge()

    devis = d.envoyer_devis(
        d.offre_chiffree(), 45_000, d.admin, derogation_motif="Geste commercial"
    ).json()

    assert devis["derogation_motif"] == "Geste commercial"
    assert devis["derogation_par"] == str(d.admin.utilisateur.id)
    assert devis["marge"] == 45_000 - 42_000 - 1350


def test_pas_de_trace_de_derogation_si_la_marge_suffit(d: DossierPrix) -> None:
    d.prendre_en_charge()

    devis = d.envoyer_devis(d.offre_chiffree(), 60_000, d.admin, derogation_motif="inutile").json()

    assert (devis["derogation_motif"], devis["derogation_par"]) == (None, None)


@pytest.mark.parametrize(
    "corps",
    [{"prix_client": 0}, {"prix_client": 60_000.5}, {"acompte": 0}, {"marge": 20_000}],
)
def test_saisie_du_devis_invalide(d: DossierPrix, corps) -> None:
    d.prendre_en_charge()
    saisie = {"offre_id": d.offre_chiffree(), "prix_client": 60_000, **corps}

    reponse = d.http.post(f"{d.base}/devis", json=saisie, headers=d.operateur.headers)

    assert reponse.status_code == 422


def test_un_seul_devis_a_la_fois(d: DossierPrix) -> None:
    devis = d.avec_devis()

    reponse = d.envoyer_devis(devis["offre_id"], 70_000)

    assert reponse.status_code == 409
    assert len(d.devis()) == 1


def test_le_client_voit_son_devis(d: DossierPrix) -> None:
    d.avec_devis()

    [vue] = d.devis(d.cliente)

    assert set(vue) == {
        "id",
        "demande_id",
        "type",
        "statut",
        "objet",
        "prix_client",
        "acompte",
        "mention",
        "cree_le",
        "expire_le",
        "repondu_le",
    }


def test_un_autre_client_ne_voit_pas_le_devis(d: DossierPrix, creer_compte) -> None:
    devis = d.avec_devis()
    intrus = creer_compte(Role.CLIENT)

    assert d.http.get(f"{d.base}/devis", headers=intrus.headers).status_code == 404
    assert d.repondre(devis["id"], "accepter", intrus).status_code == 404
    assert d.repondre(devis["id"], "refuser", intrus).status_code == 404
    assert d.devis()[0]["statut"] == "envoye"


def test_accord_du_client(d: DossierPrix) -> None:
    d.prendre_en_charge()
    retenue = d.offre_chiffree(d.premier)
    d.offre_chiffree(d.second)
    devis = d.envoyer_devis(retenue, 60_000).json()

    reponse = d.repondre(devis["id"], "accepter")

    assert reponse.status_code == 200
    assert reponse.json()["statut"] == "accepte"
    assert reponse.json()["repondu_le"]
    # D1 : sans acompte enregistré, la demande ne passe pas encore à ACCEPTEE.
    assert d.demande()["statut"] == "DEVIS_ENVOYE"
    assert statuts_des_offres(d) == ["retenue", "refusee"]

    assert d.repondre(devis["id"], "accepter").json() == reponse.json()
    refus = d.repondre(devis["id"], "refuser")
    assert (refus.status_code, refus.json()["code"]) == (409, "devis_clos")


def test_un_devis_accepte_nexpire_plus(d: DossierPrix, db_session) -> None:
    devis = d.avec_devis()
    d.repondre(devis["id"], "accepter")
    d.faire_expirer(devis["id"])

    assert service.expirer_les_devis_echus(db_session).traites == 0
    assert d.devis(d.cliente)[0]["statut"] == "accepte"
    assert d.relancer().status_code == 409


def test_refus_du_client(d: DossierPrix) -> None:
    devis = d.avec_devis()

    reponse = d.repondre(devis["id"], "refuser", motif="Trop cher")

    assert reponse.json()["statut"] == "refuse"
    assert d.demande()["statut"] == "DEVIS_REFUSE"
    assert statuts_des_offres(d) == ["proposee"]
    assert d.devis()[0]["refus_motif"] == "Trop cher"
    derniere = journal(d)[-1]
    assert (derniere["nouveau_statut"], derniere["motif"]) == ("DEVIS_REFUSE", "Trop cher")
    assert derniere["auteur_id"] == str(d.cliente.utilisateur.id)

    assert d.repondre(devis["id"], "refuser").status_code == 200
    accord = d.repondre(devis["id"], "accepter")
    assert (accord.status_code, accord.json()["code"]) == (409, "devis_clos")


def test_relance_avec_un_nouveau_devis(d: DossierPrix) -> None:
    premier = d.avec_devis(70_000)
    d.repondre(premier["id"], "refuser")

    assert d.relancer().json()["statut"] == "EN_QUALIFICATION"
    d.proposer(d.premier, premier["offre_id"], main_oeuvre=25_000, materiaux=12_000)
    second = d.envoyer_devis(premier["offre_id"], 55_000)

    assert second.status_code == 201
    ancien, nouveau = d.devis()
    # L'ancien devis garde le coût sur lequel il reposait.
    assert (ancien["statut"], ancien["cout_main_oeuvre"]) == ("refuse", 30_000)
    assert (nouveau["statut"], nouveau["cout_main_oeuvre"]) == ("envoye", 25_000)
    assert [v["statut"] for v in d.devis(d.cliente)] == ["refuse", "envoye"]


@pytest.mark.parametrize("etape", ["nouvelle", "en qualification", "devis envoyé"])
def test_relance_impossible_sans_refus(d: DossierPrix, etape: str) -> None:
    if etape == "en qualification":
        d.prendre_en_charge()
    elif etape == "devis envoyé":
        d.avec_devis()
    avant = d.demande()["statut"]

    reponse = d.relancer()

    assert reponse.status_code == 409
    assert d.demande()["statut"] == avant


@pytest.mark.parametrize("action", ["accepter", "refuser"])
def test_reponse_apres_lecheance(d: DossierPrix, action: str) -> None:
    devis = d.avec_devis()
    d.faire_expirer(devis["id"])
    # Annoncé expiré dès l'échéance, avant toute tâche planifiée.
    assert d.devis(d.cliente)[0]["statut"] == "expire"

    reponse = d.repondre(devis["id"], action)

    assert (reponse.status_code, reponse.json()["code"]) == (409, "devis_expire")
    assert d.demande()["statut"] == "DEVIS_REFUSE"
    assert statuts_des_offres(d) == ["proposee"]
    assert journal(d)[-1]["auteur_id"] is None
    # La réponse suivante reçoit le même refus.
    assert d.repondre(devis["id"], action).json()["code"] == "devis_expire"


def test_expiration_automatique(d: DossierPrix, db_session) -> None:
    devis = d.avec_devis()

    assert service.expirer_les_devis_echus(db_session).traites == 0
    d.faire_expirer(devis["id"])
    assert service.expirer_les_devis_echus(db_session).traites == 1
    assert service.expirer_les_devis_echus(db_session).traites == 0

    assert d.devis()[0]["statut"] == "expire"
    assert d.demande()["statut"] == "DEVIS_REFUSE"
    assert journal(d)[-1]["motif"] == "Devis expiré sans réponse"


def test_relance_dun_devis_echu(d: DossierPrix) -> None:
    devis = d.avec_devis()
    d.faire_expirer(devis["id"])

    reponse = d.relancer()

    assert reponse.json()["statut"] == "EN_QUALIFICATION"
    assert [ligne["nouveau_statut"] for ligne in journal(d)][-3:] == [
        "DEVIS_ENVOYE",
        "DEVIS_REFUSE",
        "EN_QUALIFICATION",
    ]


@pytest.mark.parametrize("accepte", [False, True], ids=["en attente", "accepté sans acompte"])
def test_annulation_de_la_demande(d: DossierPrix, accepte: bool) -> None:
    devis = d.avec_devis()
    if accepte:
        d.repondre(devis["id"], "accepter")

    assert annuler(d).status_code == 200

    assert d.devis()[0]["statut"] == "annule"
    assert statuts_des_offres(d) == ["refusee"]
    assert d.repondre(devis["id"], "accepter").status_code == 409


def test_un_changement_de_regle_ne_touche_pas_les_devis_envoyes(d: DossierPrix) -> None:
    premier = d.avec_devis()

    def regler(cle: str, valeur: int) -> None:
        url = f"/api/v1/admin/parametres/{cle}"
        assert d.http.put(url, json={"valeur": valeur}, headers=d.admin.headers).status_code == 200

    regler("acompte_taux", 500)
    regler("frais_encaissement_taux", 50)
    regler("devis_validite_heures", 24)
    assert d.devis()[0] == premier

    d.repondre(premier["id"], "refuser")
    d.relancer()
    nouveau = d.envoyer_devis(premier["offre_id"], 60_000).json()

    assert (nouveau["acompte"], nouveau["frais"]) == (30_000, 3000)
    duree = datetime.fromisoformat(nouveau["expire_le"]) - datetime.fromisoformat(
        nouveau["cree_le"]
    )
    assert duree == timedelta(hours=24)


def test_chaque_regle_est_en_base_dans_ses_bornes(db_session) -> None:
    for cle in parametres.Cle:
        minimum, maximum = parametres.BORNES[cle]
        assert minimum <= db_session.get(Parametre, cle.value).valeur <= maximum
    assert {p.cle for p in parametres.lister(db_session)} == set(parametres.Cle)


@pytest.mark.parametrize(
    ("cle", "valeur"),
    [
        ("marge_min_taux", 701),
        ("frais_encaissement_taux", 201),
        ("acompte_taux", 1001),
        ("devis_validite_heures", 0),
        ("consultation_max_reparateurs", 0),
    ],
)
def test_parametre_hors_bornes(d: DossierPrix, cle: str, valeur: int) -> None:
    url = f"/api/v1/admin/parametres/{cle}"

    reponse = d.http.put(url, json={"valeur": valeur}, headers=d.admin.headers)

    assert (reponse.status_code, reponse.json()["code"]) == (422, "valeur_hors_bornes")


def copie(devis: Devis) -> Devis:
    champs = (
        "demande_id",
        "offre_id",
        "prix_client",
        "acompte",
        "cout_main_oeuvre",
        "cout_materiaux",
        "frais",
        "cree_par",
        "expire_le",
    )
    return Devis(**{champ: getattr(devis, champ) for champ in champs})


@pytest.mark.parametrize(
    ("statut", "index"),
    [
        (StatutDevis.ENVOYE, "uq_devis_en_attente"),
        (StatutDevis.ACCEPTE, "uq_devis_initial_accepte"),
    ],
)
def test_la_base_refuse_un_second_devis(d: DossierPrix, db_session, statut, index) -> None:
    existant = db_session.get(Devis, uuid.UUID(d.avec_devis()["id"]))
    existant.statut = statut
    db_session.commit()
    second = copie(existant)
    second.statut = statut

    db_session.add(second)

    with pytest.raises(IntegrityError, match=index):
        db_session.commit()


def test_la_base_refuse_deux_offres_retenues(d: DossierPrix, db_session) -> None:
    d.prendre_en_charge()
    for reparateur in (d.premier, d.second):
        d.offre_chiffree(reparateur)
    offres = [db_session.get(Offre, uuid.UUID(o["id"])) for o in d.offres()]
    for offre in offres:
        offre.statut = StatutOffre.RETENUE

    with pytest.raises(IntegrityError, match="uq_offre_initiale_retenue"):
        db_session.commit()
