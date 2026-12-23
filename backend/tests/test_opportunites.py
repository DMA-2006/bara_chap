"""Besoins publiés proposés aux prestataires, et leur intérêt."""

import uuid

from app.modules.comptes.models import Role
from app.modules.reparateurs.models import Reparateur

OPPORTUNITES = "/api/v1/moi/opportunites"


def _plomberie(creer_demande, cliente, **champs) -> dict:
    # La cliente des tests est à Cocody, comme les prestataires des tests.
    return creer_demande(cliente, categorie="plomberie", **champs)


def _lister(client, compte, **params) -> list[dict]:
    reponse = client.get(OPPORTUNITES, params=params, headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def _interet(client, compte, demande_id: str, methode: str = "POST"):
    return client.request(methode, f"{OPPORTUNITES}/{demande_id}/interet", headers=compte.headers)


def test_seuls_les_besoins_de_ses_metiers_et_communes(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    bon = _plomberie(creer_demande, cliente)
    _plomberie(creer_demande, cliente, commune="yopougon")
    creer_demande(cliente, categorie="electricite")

    lignes = _lister(client, plombier)

    assert [ligne["id"] for ligne in lignes] == [bon["id"]]
    ligne = lignes[0]
    assert ligne["metier"] == "plomberie"
    assert ligne["commune"] == "cocody"
    assert ligne["urgence"] == "normale"
    assert ligne["reference"] == bon["reference"]
    assert ligne["deja_interesse"] is False


def test_ni_client_ni_adresse_ni_coordonnees(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    _plomberie(
        creer_demande,
        cliente,
        description="Fuite sous l'évier, appelez le 07 07 12 34 56 ou awa@exemple.ci",
    )

    (ligne,) = _lister(client, plombier)

    assert set(ligne) == {
        "id",
        "reference",
        "metier",
        "description",
        "commune",
        "urgence",
        "cree_le",
        "deja_interesse",
        "distance_km",
    }
    assert "07 07 12 34 56" not in ligne["description"]
    assert "awa@exemple.ci" not in ligne["description"]
    assert ligne["description"].startswith("Fuite sous l'évier")


def test_les_besoins_deja_pris_disparaissent(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    operateur = creer_compte(Role.OPERATEUR)
    en_qualification = _plomberie(creer_demande, cliente)
    annulee = _plomberie(creer_demande, cliente)
    url = f"/api/v1/demandes/{en_qualification['id']}/prendre-en-charge"
    assert client.post(url, headers=operateur.headers).status_code == 200
    url = f"/api/v1/demandes/{annulee['id']}/annuler"
    assert client.post(url, json={}, headers=cliente.headers).status_code == 200

    assert [ligne["id"] for ligne in _lister(client, plombier)] == [en_qualification["id"]]
    reponse = _interet(client, plombier, annulee["id"])
    assert reponse.status_code == 409
    assert reponse.json()["code"] == "opportunite_fermee"


def test_filtres_et_pagination(
    client, creer_compte, creer_reparateur_valide, creer_demande, db_session
) -> None:
    plombier = creer_reparateur_valide()
    fiche = db_session.get(Reparateur, plombier.utilisateur.id)
    fiche.metiers = ["plomberie", "peinture"]
    fiche.communes = ["cocody", "plateau"]
    db_session.commit()
    cliente = creer_compte(Role.CLIENT)
    premiere = _plomberie(creer_demande, cliente)
    peinture = creer_demande(cliente, categorie="peinture", commune="plateau")

    assert [o["id"] for o in _lister(client, plombier, metier="peinture")] == [peinture["id"]]
    assert [o["id"] for o in _lister(client, plombier, commune="cocody")] == [premiere["id"]]
    # Les plus proches d'abord (Cocody, sa première commune, avant le Plateau).
    assert [o["id"] for o in _lister(client, plombier, limite=1)] == [premiere["id"]]
    assert [o["id"] for o in _lister(client, plombier, decalage=1)] == [peinture["id"]]


def test_prestataire_non_valide_refuse(client, creer_compte, creer_demande) -> None:
    candidat = creer_compte(Role.REPARATEUR)
    demande = _plomberie(creer_demande, creer_compte(Role.CLIENT))

    liste = client.get(OPPORTUNITES, headers=candidat.headers)
    interet = _interet(client, candidat, demande["id"])

    assert liste.status_code == 409
    assert liste.json()["code"] == "prestataire_non_valide"
    assert interet.status_code == 409
    assert interet.json()["code"] == "prestataire_non_valide"


def test_un_client_n_y_a_pas_acces(client, creer_compte) -> None:
    cliente = creer_compte(Role.CLIENT)
    assert client.get(OPPORTUNITES, headers=cliente.headers).status_code == 403


def test_interet_idempotent_et_retrait(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    operateur = creer_compte(Role.OPERATEUR)
    demande = _plomberie(creer_demande, cliente)
    interets = f"/api/v1/demandes/{demande['id']}/interets"

    premier = _interet(client, plombier, demande["id"])
    second = _interet(client, plombier, demande["id"])

    assert premier.status_code == 201, premier.text
    assert second.status_code == 200
    assert second.json() == premier.json()
    assert _lister(client, plombier)[0]["deja_interesse"] is True
    (vu,) = client.get(interets, headers=operateur.headers).json()
    assert vu["reparateur_id"] == str(plombier.utilisateur.id)
    assert vu["telephone"] == plombier.utilisateur.telephone
    assert vu["en_regle"] is True
    assert vu["deja_consulte"] is False

    assert _interet(client, plombier, demande["id"], "DELETE").status_code == 204
    assert _interet(client, plombier, demande["id"], "DELETE").status_code == 204
    assert client.get(interets, headers=operateur.headers).json() == []
    assert _lister(client, plombier)[0]["deja_interesse"] is False


def test_interet_hors_zone_ou_hors_metier_refuse(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    ailleurs = _plomberie(creer_demande, cliente, commune="yopougon")
    autre_metier = creer_demande(cliente, categorie="electricite")

    for demande in (ailleurs, autre_metier):
        reponse = _interet(client, plombier, demande["id"])
        assert reponse.status_code == 409
        assert reponse.json()["code"] == "opportunite_hors_profil"
    assert _interet(client, plombier, str(uuid.uuid4())).status_code == 404


def test_l_equipe_voit_qui_elle_a_deja_consulte(dossier_prix, db_session) -> None:
    fiche = db_session.get(Reparateur, dossier_prix.premier.utilisateur.id)
    fiche.metiers = ["climatisation"]
    db_session.commit()
    http, base = dossier_prix.http, dossier_prix.base
    assert _interet(http, dossier_prix.premier, dossier_prix.id).status_code == 201
    dossier_prix.prendre_en_charge()
    assert dossier_prix.consulter(dossier_prix.premier).status_code == 201

    (vu,) = http.get(f"{base}/interets", headers=dossier_prix.operateur.headers).json()

    assert vu["deja_consulte"] is True
    reponse = http.get(
        f"/api/v1/demandes/{uuid.uuid4()}/interets", headers=dossier_prix.operateur.headers
    )
    assert reponse.status_code == 404
