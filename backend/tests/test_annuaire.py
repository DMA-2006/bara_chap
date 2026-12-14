"""Profil public des prestataires, galerie de réalisations et annuaire."""

import uuid

import pytest

from app.modules.comptes.models import Role
from app.modules.reparateurs.models import Reparateur, StatutReparateur
from tests.prix import photo

ANNUAIRE = "/api/v1/prestataires"
MON_PROFIL = "/api/v1/moi/prestataire"
REALISATIONS = "/api/v1/moi/realisations"


def _fiche(db_session, compte) -> Reparateur:
    return db_session.get(Reparateur, compte.utilisateur.id)


def _chercher(client, compte, **params) -> list[dict]:
    reponse = client.get(ANNUAIRE, params=params, headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def _ids(lignes: list[dict]) -> set[str]:
    return {ligne["id"] for ligne in lignes}


def _envoyer_realisation(client, compte, legende=None, cle_envoi=None, contenu=None):
    data = {}
    if legende is not None:
        data["legende"] = legende
    if cle_envoi is not None:
        data["cle_envoi"] = str(cle_envoi)
    return client.post(
        REALISATIONS,
        data=data,
        files={"fichier": ("travail.jpg", contenu or photo(), "image/jpeg")},
        headers=compte.headers,
    )


# Annuaire


def test_seuls_les_prestataires_valides_et_actifs_figurent(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    valide = creer_reparateur_valide()
    candidat = creer_compte(Role.REPARATEUR)
    a_examiner = creer_compte(Role.REPARATEUR)
    _fiche(db_session, a_examiner).statut = StatutReparateur.A_EXAMINER
    suspendu = creer_reparateur_valide()
    _fiche(db_session, suspendu).statut = StatutReparateur.SUSPENDU
    desactive = creer_reparateur_valide()
    desactive.utilisateur.actif = False
    db_session.commit()
    cliente = creer_compte(Role.CLIENT)

    ids = _ids(_chercher(client, cliente))

    assert str(valide.utilisateur.id) in ids
    for absent in (candidat, a_examiner, suspendu, desactive):
        assert str(absent.utilisateur.id) not in ids


def test_aucune_donnee_sensible_dans_l_annuaire(
    client, creer_compte, creer_reparateur_valide
) -> None:
    valide = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)

    (ligne,) = _chercher(client, cliente)
    profil = client.get(f"{ANNUAIRE}/{valide.utilisateur.id}", headers=cliente.headers).json()

    for vue in (ligne, profil):
        for interdit in (
            "numero_paiement",
            "reference_nom",
            "reference_telephone",
            "score_interne",
            "a_une_piece_identite",
            "email",
            "statut",
        ):
            assert interdit not in vue
    assert ligne["telephone"] == valide.utilisateur.telephone
    assert ligne["nb_missions_terminees"] == 0
    assert ligne["disponible"] is True
    assert ligne["horaires"] == []
    assert ligne["membre_depuis"]


def test_filtres_metier_commune_disponibilite(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    plombier = creer_reparateur_valide()
    electricien = creer_reparateur_valide()
    fiche = _fiche(db_session, electricien)
    fiche.metiers = ["electricite"]
    fiche.communes = ["yopougon", "abobo"]
    fiche.disponible = False
    db_session.commit()
    cliente = creer_compte(Role.CLIENT)
    p, e = str(plombier.utilisateur.id), str(electricien.utilisateur.id)

    assert _ids(_chercher(client, cliente, metier="electricite")) == {e}
    assert _ids(_chercher(client, cliente, metier="plomberie")) == {p}
    assert _ids(_chercher(client, cliente, commune="abobo")) == {e}
    assert _ids(_chercher(client, cliente, commune="cocody", metier="electricite")) == set()
    assert _ids(_chercher(client, cliente, disponible="false")) == {e}
    # Les disponibles d'abord.
    assert [ligne["id"] for ligne in _chercher(client, cliente)] == [p, e]
    assert (
        client.get(ANNUAIRE, params={"metier": "astronaute"}, headers=cliente.headers).status_code
        == 422
    )


def test_recherche_libre_sans_casse_ni_accents(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    yao = creer_reparateur_valide()
    yao.utilisateur.nom = "Yao Kouassi Éric"
    _fiche(db_session, yao).description = "Spécialiste des chauffe-eau et des fuites"
    autre = creer_reparateur_valide()
    _fiche(db_session, autre).metiers = ["groupe_electrogene"]
    db_session.commit()
    cliente = creer_compte(Role.CLIENT)
    y, a = str(yao.utilisateur.id), str(autre.utilisateur.id)

    assert _ids(_chercher(client, cliente, q="SPECIALISTE")) == {y}
    assert _ids(_chercher(client, cliente, q="eric kouassi")) == {y}
    assert _ids(_chercher(client, cliente, q="chauffe fuites")) == {y}
    assert _ids(_chercher(client, cliente, q="groupe électrogène")) == {a}
    assert _ids(_chercher(client, cliente, q="cocody")) == {y, a}
    # Les jokers SQL sont des caractères ordinaires.
    assert _ids(_chercher(client, cliente, q="%")) == set()
    assert _ids(_chercher(client, cliente, q="yao%")) == set()


def test_pagination(client, creer_compte, creer_reparateur_valide) -> None:
    for _ in range(3):
        creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)

    tous = _chercher(client, cliente)
    page = _chercher(client, cliente, limite=2, decalage=1)

    assert len(tous) == 3
    assert [ligne["id"] for ligne in page] == [ligne["id"] for ligne in tous[1:3]]


def test_badges(client, creer_compte, creer_reparateur_valide, db_session) -> None:
    valide = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    (ligne,) = _chercher(client, cliente)
    assert set(ligne["badges"]) == {"telephone", "valide"}

    fiche = _fiche(db_session, valide)
    fiche.reference_nom, fiche.reference_telephone = "Awa Koné", "+2250700000099"
    fiche.inscrit_le = fiche.utilisateur.cree_le
    fiche.photo_cle = "reparateurs/x/visage.jpg"
    db_session.commit()

    (ligne,) = _chercher(client, cliente)
    assert set(ligne["badges"]) == {"email_confirme", "photo", "telephone", "reference", "valide"}
    assert ligne["a_photo"] is True


def test_description_tronquee_dans_la_liste(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    valide = creer_reparateur_valide()
    _fiche(db_session, valide).description = "a" * 600
    db_session.commit()
    cliente = creer_compte(Role.CLIENT)

    (ligne,) = _chercher(client, cliente)
    profil = client.get(f"{ANNUAIRE}/{valide.utilisateur.id}", headers=cliente.headers).json()

    assert len(ligne["description"]) == 160
    assert ligne["description"].endswith("…")
    assert profil["description"] == "a" * 600


# Profil public


def test_profil_hors_annuaire_invisible_sauf_pour_lui_et_l_equipe(client, creer_compte) -> None:
    candidat = creer_compte(Role.REPARATEUR)
    url = f"{ANNUAIRE}/{candidat.utilisateur.id}"

    assert client.get(url, headers=creer_compte(Role.CLIENT).headers).status_code == 404
    assert client.get(url, headers=creer_compte(Role.REPARATEUR).headers).status_code == 404
    assert client.get(url, headers=candidat.headers).status_code == 200
    assert client.get(url, headers=creer_compte(Role.OPERATEUR).headers).status_code == 200
    assert client.get(f"{ANNUAIRE}/{uuid.uuid4()}", headers=candidat.headers).json()["code"] == (
        "prestataire_introuvable"
    )


def test_photo_du_profil(client, creer_compte, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)
    url = f"{ANNUAIRE}/{valide.utilisateur.id}/photo"
    assert client.get(url, headers=cliente.headers).status_code == 404

    admin = creer_compte(Role.ADMIN)
    envoi = client.put(
        f"/api/v1/admin/reparateurs/{valide.utilisateur.id}/photo",
        files={"fichier": ("visage.jpg", photo(), "image/jpeg")},
        headers=admin.headers,
    )
    assert envoi.status_code == 200, envoi.text

    reponse = client.get(url, headers=cliente.headers)
    assert reponse.status_code == 200
    assert reponse.headers["content-type"] == "image/jpeg"
    assert reponse.content.startswith(b"\xff\xd8")


# Modification du profil


def test_modifier_son_profil(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    horaires = [
        {"jour": "sam", "debut": "08:00", "fin": "13:00"},
        {"jour": "lun", "debut": "14:00", "fin": "18:00"},
        {"jour": "lun", "debut": "08:00", "fin": "12:00"},
    ]

    reponse = client.patch(
        MON_PROFIL,
        json={
            "description": "  Plombier depuis 10 ans, dépannage rapide  ",
            "horaires": horaires,
            "disponible": False,
            "communes": ["cocody", "bingerville"],
        },
        headers=valide.headers,
    )

    assert reponse.status_code == 200, reponse.text
    profil = reponse.json()
    assert profil["description"] == "Plombier depuis 10 ans, dépannage rapide"
    # Triées par jour puis par heure.
    assert [(p["jour"], p["debut"]) for p in profil["horaires"]] == [
        ("lun", "08:00"),
        ("lun", "14:00"),
        ("sam", "08:00"),
    ]
    assert profil["disponible"] is False
    assert profil["communes"] == ["cocody", "bingerville"]
    assert profil["statut"] == "valide"
    assert profil["visible_dans_annuaire"] is True
    assert client.get(MON_PROFIL, headers=valide.headers).json() == profil

    # Un champ absent ne change pas ; une description vide s'efface.
    reponse = client.patch(MON_PROFIL, json={"description": ""}, headers=valide.headers)
    assert reponse.json()["description"] is None
    assert reponse.json()["disponible"] is False
    assert len(reponse.json()["horaires"]) == 3


@pytest.mark.parametrize(
    "horaires",
    [
        [{"jour": "lun", "debut": "18:00", "fin": "08:00"}],
        [{"jour": "lun", "debut": "08:00", "fin": "08:00"}],
        [
            {"jour": "mar", "debut": "08:00", "fin": "12:00"},
            {"jour": "mar", "debut": "11:00", "fin": "15:00"},
        ],
        [{"jour": "lundi", "debut": "08:00", "fin": "12:00"}],
        [{"jour": "lun", "debut": "8h", "fin": "12:00"}],
        [{"jour": "lun", "debut": "24:00", "fin": "25:00"}],
        [{"jour": "lun", "debut": "08:00", "fin": "12:00", "pause": True}],
        [{"jour": "lun", "debut": f"{h:02d}:00", "fin": f"{h:02d}:30"} for h in range(15)],
    ],
)
def test_horaires_incoherents_refuses(client, creer_reparateur_valide, horaires) -> None:
    valide = creer_reparateur_valide()
    reponse = client.patch(MON_PROFIL, json={"horaires": horaires}, headers=valide.headers)
    assert reponse.status_code == 422


def test_description_trop_longue_refusee(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    reponse = client.patch(MON_PROFIL, json={"description": "a" * 601}, headers=valide.headers)
    assert reponse.status_code == 422


def test_metiers_un_valide_ne_peut_qu_en_retirer(
    client, creer_reparateur_valide, db_session
) -> None:
    valide = creer_reparateur_valide()
    _fiche(db_session, valide).metiers = ["plomberie", "electricite"]
    db_session.commit()

    ajout = client.patch(
        MON_PROFIL, json={"metiers": ["plomberie", "peinture"]}, headers=valide.headers
    )
    retrait = client.patch(MON_PROFIL, json={"metiers": ["plomberie"]}, headers=valide.headers)

    assert ajout.status_code == 409
    assert ajout.json()["code"] == "metiers_a_faire_valider"
    assert retrait.status_code == 200
    assert retrait.json()["metiers"] == ["plomberie"]
    # Ni liste vide, ni null qui effacerait.
    assert client.patch(MON_PROFIL, json={"metiers": []}, headers=valide.headers).status_code == 422
    nul = client.patch(MON_PROFIL, json={"metiers": None}, headers=valide.headers)
    assert nul.status_code == 200
    assert nul.json()["metiers"] == ["plomberie"]


def test_un_candidat_choisit_librement_ses_metiers(client, creer_compte) -> None:
    candidat = creer_compte(Role.REPARATEUR)

    reponse = client.patch(
        MON_PROFIL, json={"metiers": ["peinture", "carrelage"]}, headers=candidat.headers
    )

    assert reponse.status_code == 200
    assert reponse.json()["metiers"] == ["peinture", "carrelage"]
    assert reponse.json()["visible_dans_annuaire"] is False


def test_champ_inconnu_refuse(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    reponse = client.patch(
        MON_PROFIL, json={"numero_paiement": "+2250700000001"}, headers=valide.headers
    )
    assert reponse.status_code == 422


# Galerie de réalisations


def test_ajouter_voir_et_retirer_une_realisation(
    client, creer_compte, creer_reparateur_valide
) -> None:
    valide = creer_reparateur_valide()
    cliente = creer_compte(Role.CLIENT)

    reponse = _envoyer_realisation(client, valide, legende="  Salle de bain refaite  ")
    assert reponse.status_code == 201, reponse.text
    photo_lue = reponse.json()
    assert photo_lue["legende"] == "Salle de bain refaite"

    profil = client.get(f"{ANNUAIRE}/{valide.utilisateur.id}", headers=cliente.headers).json()
    assert profil["realisations"] == [photo_lue]
    url = f"{ANNUAIRE}/{valide.utilisateur.id}/realisations/{photo_lue['id']}"
    image = client.get(url, headers=cliente.headers)
    assert image.status_code == 200
    assert image.content.startswith(b"\xff\xd8")

    assert (
        client.delete(f"{REALISATIONS}/{photo_lue['id']}", headers=valide.headers).status_code
        == 204
    )
    assert client.get(url, headers=cliente.headers).status_code == 404
    assert client.get(MON_PROFIL, headers=valide.headers).json()["realisations"] == []


def test_realisation_renvoyee_sans_doublon(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    cle = uuid.uuid4()

    premier = _envoyer_realisation(client, valide, cle_envoi=cle)
    second = _envoyer_realisation(client, valide, cle_envoi=cle)

    assert premier.status_code == 201
    assert second.status_code == 200
    assert second.json()["id"] == premier.json()["id"]
    assert len(client.get(MON_PROFIL, headers=valide.headers).json()["realisations"]) == 1


def test_douze_realisations_au_plus(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    for _ in range(12):
        assert _envoyer_realisation(client, valide).status_code == 201

    reponse = _envoyer_realisation(client, valide)

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "trop_de_realisations"


def test_realisation_qui_n_est_pas_une_image(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    reponse = _envoyer_realisation(client, valide, contenu=b"%PDF-1.7 ...")
    assert reponse.status_code == 415


def test_legende_trop_longue(client, creer_reparateur_valide) -> None:
    valide = creer_reparateur_valide()
    assert _envoyer_realisation(client, valide, legende="a" * 141).status_code == 422


def test_on_ne_retire_que_ses_propres_realisations(
    client, creer_compte, creer_reparateur_valide
) -> None:
    proprietaire = creer_reparateur_valide()
    autre = creer_reparateur_valide()
    photo_id = _envoyer_realisation(client, proprietaire).json()["id"]

    reponse = client.delete(f"{REALISATIONS}/{photo_id}", headers=autre.headers)
    # La photo d'un autre prestataire n'est pas servie sous un mauvais identifiant.
    mauvaise_url = f"{ANNUAIRE}/{autre.utilisateur.id}/realisations/{photo_id}"

    assert reponse.status_code == 404
    assert client.get(mauvaise_url, headers=autre.headers).status_code == 404
    assert len(client.get(MON_PROFIL, headers=proprietaire.headers).json()["realisations"]) == 1


def test_galerie_d_un_candidat_invisible_pour_les_clients(client, creer_compte) -> None:
    candidat = creer_compte(Role.REPARATEUR)
    photo_id = _envoyer_realisation(client, candidat).json()["id"]
    url = f"{ANNUAIRE}/{candidat.utilisateur.id}/realisations/{photo_id}"

    assert client.get(url, headers=creer_compte(Role.CLIENT).headers).status_code == 404
    assert client.get(url, headers=candidat.headers).status_code == 200


def test_missions_terminees_comptees(client, terrain) -> None:
    terrain.validee()

    lignes = _chercher(client, terrain.cliente, metier="plomberie")
    par_id = {ligne["id"]: ligne for ligne in lignes}

    assert par_id[str(terrain.premier.utilisateur.id)]["nb_missions_terminees"] == 1
    assert par_id[str(terrain.second.utilisateur.id)]["nb_missions_terminees"] == 0
    # Le plus expérimenté d'abord, à disponibilité égale.
    assert lignes[0]["id"] == str(terrain.premier.utilisateur.id)
