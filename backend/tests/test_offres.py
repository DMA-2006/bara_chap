"""Consultation des réparateurs : ce qu'ils voient et les prix qu'ils envoient."""

import uuid

import pytest
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError

from app.modules.comptes.models import Role
from app.modules.offres.models import Offre, StatutOffre
from tests.prix import DossierPrix, photo


def mission(d: DossierPrix, reparateur, offre_id: str) -> dict:
    return d.http.get(f"/api/v1/moi/offres/{offre_id}", headers=reparateur.headers).json()


def telecharger(d: DossierPrix, compte, piece_id: str) -> int:
    url = f"/api/v1/pieces-jointes/{piece_id}/contenu"
    return d.http.get(url, headers=compte.headers).status_code


def decliner(d: DossierPrix, reparateur, offre_id: str):
    return d.http.post(f"/api/v1/moi/offres/{offre_id}/decliner", headers=reparateur.headers)


def refuser(d: DossierPrix, offre_id: str):
    return d.http.post(f"{d.base}/offres/{offre_id}/refuser", headers=d.operateur.headers)


@pytest.fixture
def d(dossier_prix: DossierPrix) -> DossierPrix:
    dossier_prix.prendre_en_charge()
    return dossier_prix


def test_le_reparateur_recoit_ce_que_barachap_ecrit(d: DossierPrix) -> None:
    offre = d.consulter(d.premier)

    assert offre.status_code == 201
    liste = d.http.get("/api/v1/moi/offres", headers=d.premier.headers).json()
    assert [o["id"] for o in liste] == [offre.json()["id"]]
    # Rien qui identifie le client : ni la description d'origine, ni l'entreprise.
    assert set(liste[0]) == {
        "id",
        "demande_id",
        "reference",
        "categorie",
        "urgence",
        "commune",
        "statut",
        "peut_repondre",
        "description",
        "pieces",
        "prix_main_oeuvre",
        "prix_materiaux",
        "delai_heures",
        "sollicitee_le",
        "repondu_le",
    }
    assert liste[0]["description"] == "Climatiseur de 12 000 BTU qui ne refroidit plus"
    assert "Jardins" not in str(liste)
    assert (liste[0]["statut"], liste[0]["peut_repondre"]) == ("sollicitee", True)


def test_pas_de_consultation_avant_la_prise_en_charge(dossier_prix: DossierPrix) -> None:
    reponse = dossier_prix.consulter(dossier_prix.premier)

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "consultation_close"


@pytest.mark.parametrize("etat", ["en_attente", "suspendu"])
def test_seul_un_reparateur_en_regle_est_consulte(d: DossierPrix, creer_compte, etat) -> None:
    if etat == "en_attente":
        reparateur = creer_compte(Role.REPARATEUR)
    else:
        reparateur = d.premier
        url = f"/api/v1/admin/reparateurs/{reparateur.utilisateur.id}/suspendre"
        d.http.post(url, headers=d.admin.headers)

    reponse = d.consulter(reparateur)

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "reparateur_non_valide"


def test_trois_reparateurs_au_plus(d: DossierPrix) -> None:
    troisieme, quatrieme = d.creer_reparateur(), d.creer_reparateur()
    offres = [d.consulter(r).json()["id"] for r in (d.premier, d.second, troisieme)]

    refus = d.consulter(quatrieme)
    assert refus.status_code == 409
    assert refus.json()["code"] == "trop_de_reparateurs"

    # Un renoncement libère une place, qui ne peut pas servir deux fois.
    decliner(d, d.premier, offres[0])
    assert d.consulter(quatrieme).status_code == 201
    assert d.consulter(d.premier).status_code == 409


def test_le_nombre_de_consultes_est_un_parametre(d: DossierPrix) -> None:
    url = "/api/v1/admin/parametres/consultation_max_reparateurs"
    d.http.put(url, json={"valeur": 1}, headers=d.admin.headers)

    assert d.consulter(d.premier).status_code == 201
    assert d.consulter(d.second).status_code == 409


def test_consulter_de_nouveau_met_a_jour_sans_doublon(d: DossierPrix) -> None:
    offre_id = d.offre_chiffree()

    reponse = d.consulter(d.premier, description="Précision : au deuxième étage")

    assert reponse.status_code == 200
    assert reponse.json()["id"] == offre_id
    assert reponse.json()["statut"] == "proposee"  # son prix est conservé
    assert reponse.json()["description"] == "Précision : au deuxième étage"
    assert len(d.offres()) == 1


def test_consulter_un_reparateur_ecarte_repart_de_zero(d: DossierPrix) -> None:
    offre_id = d.offre_chiffree()
    refuser(d, offre_id)

    reponse = d.consulter(d.premier).json()

    assert (reponse["id"], reponse["statut"]) == (offre_id, "sollicitee")
    assert reponse["prix_main_oeuvre"] is None


def test_prix_propose_puis_corrige(d: DossierPrix) -> None:
    offre_id = d.offre_chiffree(main_oeuvre=30_000, materiaux=12_000)

    corrige = d.proposer(d.premier, offre_id, main_oeuvre=25_000, materiaux=12_000)

    assert corrige.status_code == 200
    [offre] = d.offres()
    assert (offre["statut"], offre["cout_total"]) == ("proposee", 37_000)
    assert offre["prix_client_minimum"] == 48_052


@pytest.mark.parametrize(
    "changement",
    [
        {"prix_main_oeuvre": 0},
        {"prix_main_oeuvre": -1},
        {"prix_main_oeuvre": 1000.5},
        {"prix_main_oeuvre": "30000"},
        {"prix_main_oeuvre": 200_000_000},
        {"prix_materiaux": -1},
        {"prix_materiaux": None},
        {"delai_heures": 0},
        {"statut": "retenue"},
    ],
)
def test_prix_invalides(d: DossierPrix, changement) -> None:
    offre_id = d.consulter(d.premier).json()["id"]
    corps = {"prix_main_oeuvre": 1000, "prix_materiaux": 0, "delai_heures": 1, **changement}

    reponse = d.http.put(
        f"/api/v1/moi/offres/{offre_id}/prix", json=corps, headers=d.premier.headers
    )

    assert reponse.status_code == 422


def test_la_base_refuse_une_offre_proposee_sans_prix(d: DossierPrix, db_session) -> None:
    offre_id = uuid.UUID(d.consulter(d.premier).json()["id"])

    with pytest.raises(IntegrityError, match="ck_offre_reparateur_prix_renseignes"):
        db_session.execute(
            update(Offre).where(Offre.id == offre_id).values(statut=StatutOffre.PROPOSEE)
        )


def test_une_offre_nappartient_qua_son_reparateur(d: DossierPrix) -> None:
    offre_id = d.offre_chiffree(d.premier)
    d.consulter(d.second)
    url = f"/api/v1/moi/offres/{offre_id}"

    assert d.http.get(url, headers=d.second.headers).status_code == 404
    assert d.proposer(d.second, offre_id, main_oeuvre=1).status_code == 404
    assert decliner(d, d.second, offre_id).status_code == 404
    assert d.offres()[0]["prix_main_oeuvre"] == 30_000


def test_renoncer(d: DossierPrix) -> None:
    offre_id = d.consulter(d.premier).json()["id"]

    premier, repete = decliner(d, d.premier, offre_id), decliner(d, d.premier, offre_id)

    assert (premier.status_code, repete.status_code) == (200, 200)
    vue = repete.json()
    assert (vue["statut"], vue["peut_repondre"]) == ("declinee", False)
    assert (vue["description"], vue["pieces"]) == (None, [])
    assert d.proposer(d.premier, offre_id).status_code == 409


def test_prix_fige_une_fois_le_devis_parti(d: DossierPrix) -> None:
    offre_id = d.offre_chiffree()
    d.envoyer_devis(offre_id, 60_000)

    # Le renvoi du même prix après une coupure est accepté, tout changement refusé.
    assert d.proposer(d.premier, offre_id).status_code == 200
    changement = d.proposer(d.premier, offre_id, main_oeuvre=40_000)
    assert changement.status_code == 409
    assert changement.json()["code"] == "consultation_close"
    assert decliner(d, d.premier, offre_id).status_code == 409


def test_un_reparateur_suspendu_perd_ses_offres(d: DossierPrix) -> None:
    offre_id = d.consulter(d.premier).json()["id"]
    url = f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/suspendre"
    d.http.post(url, headers=d.admin.headers)

    assert d.http.get("/api/v1/moi/offres", headers=d.premier.headers).json() == []
    assert d.proposer(d.premier, offre_id).status_code == 404


def test_seuls_les_fichiers_choisis_sont_partages(d: DossierPrix) -> None:
    montree, cachee = d.ajouter_photo(), d.ajouter_photo()

    offre = d.consulter(d.premier, piece_ids=[montree, montree]).json()
    d.consulter(d.second)

    assert [p["id"] for p in mission(d, d.premier, offre["id"])["pieces"]] == [montree]
    assert telecharger(d, d.premier, montree) == 200
    assert telecharger(d, d.premier, cachee) == 404
    assert telecharger(d, d.second, montree) == 404
    assert telecharger(d, d.creer_reparateur(), montree) == 404


@pytest.mark.parametrize("fin", ["renoncement", "refus", "annulation", "suspension"])
def test_le_partage_sarrete_avec_la_consultation(d: DossierPrix, fin: str) -> None:
    piece = d.ajouter_photo()
    offre_id = d.consulter(d.premier, piece_ids=[piece]).json()["id"]

    if fin == "renoncement":
        decliner(d, d.premier, offre_id)
    elif fin == "refus":
        assert refuser(d, offre_id).status_code == 200
    elif fin == "annulation":
        d.http.post(f"{d.base}/annuler", headers=d.cliente.headers)
    else:
        url = f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/suspendre"
        d.http.post(url, headers=d.admin.headers)

    assert telecharger(d, d.premier, piece) == 404


def envoyer_dans_le_fil(d: DossierPrix, compte, **champs) -> str:
    reponse = d.http.post(
        f"{d.base}/messages/fichier",
        data={"cle_envoi": str(uuid.uuid4()), **champs},
        files={"fichier": ("envoi.jpg", photo(), "image/jpeg")},
        headers=compte.headers,
    )
    assert reponse.status_code == 201, reponse.text
    return reponse.json()["piece_jointe"]["id"]


def test_une_photo_du_fil_client_se_partage(d: DossierPrix) -> None:
    piece = envoyer_dans_le_fil(d, d.cliente)

    assert d.consulter(d.premier, piece_ids=[piece]).status_code == 201
    assert telecharger(d, d.premier, piece) == 200


@pytest.mark.parametrize("origine", ["fil d'un réparateur", "autre demande", "inconnu"])
def test_fichiers_qui_ne_se_partagent_pas(d: DossierPrix, creer_demande, origine) -> None:
    if origine == "fil d'un réparateur":
        piece = envoyer_dans_le_fil(
            d, d.operateur, canal="reparateur", reparateur_id=str(d.second.utilisateur.id)
        )
    elif origine == "autre demande":
        autre = DossierPrix.__new__(DossierPrix)
        autre.__dict__.update(d.__dict__)
        autre.base = f"/api/v1/demandes/{creer_demande(d.cliente)['id']}"
        piece = autre.ajouter_photo()
    else:
        piece = str(uuid.uuid4())

    reponse = d.consulter(d.premier, piece_ids=[piece])

    assert reponse.status_code == 422
    assert reponse.json()["code"] == "fichier_non_partageable"
    assert d.offres() == []


def test_la_consultation_ouvre_le_fil_du_reparateur(d: DossierPrix) -> None:
    messages = f"{d.base}/messages"
    question = {"cle_envoi": str(uuid.uuid4()), "contenu": "Quelle marque ?"}
    assert d.http.post(messages, json=question, headers=d.premier.headers).status_code == 404

    offre_id = d.consulter(d.premier).json()["id"]
    assert d.http.post(messages, json=question, headers=d.premier.headers).status_code == 201
    assert d.http.get(messages, headers=d.second.headers).status_code == 404

    # Une consultation sans message se referme quand le réparateur est écarté.
    autre = d.consulter(d.second).json()["id"]
    refuser(d, autre)
    assert d.http.get(messages, headers=d.second.headers).status_code == 404
    assert mission(d, d.premier, offre_id)["statut"] == "sollicitee"


def test_loffre_dune_autre_demande_est_introuvable(d: DossierPrix, creer_demande) -> None:
    offre_id = d.consulter(d.premier).json()["id"]
    autre = creer_demande(d.cliente)["id"]
    url = f"/api/v1/demandes/{autre}/offres/{offre_id}/refuser"

    assert d.http.post(url, headers=d.operateur.headers).status_code == 404
