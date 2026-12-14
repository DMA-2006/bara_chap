"""Géolocalisation : communes les plus proches, position des prestataires, distances."""

import json
import uuid

import pytest
from sqlalchemy import update

from app.modules.comptes.models import Role
from app.modules.demandes.models import Demande
from app.modules.referentiel import (
    CENTRES,
    Commune,
    commune_la_plus_proche,
    dans_le_pays,
    distance_km,
)
from app.modules.reparateurs.models import Reparateur

GEO = "/api/v1/geo/commune"
POSITION = "/api/v1/moi/position"
ANNUAIRE = "/api/v1/prestataires"
MON_PROFIL = "/api/v1/moi/prestataire"
OPPORTUNITES = "/api/v1/moi/opportunites"

# Une position précise, dont aucun chiffre au-delà de la 3e décimale ne doit sortir.
ATELIER = (5.348_765_4, -4.071_234_5)  # Yopougon
COCODY = (5.360, -3.980)


def _fiche(db_session, compte) -> Reparateur:
    return db_session.get(Reparateur, compte.utilisateur.id)


def _placer(db_session, compte, point=None, communes=None) -> None:
    fiche = _fiche(db_session, compte)
    if point is not None:
        fiche.latitude, fiche.longitude = point
    if communes is not None:
        fiche.communes = communes
    db_session.commit()


def _chercher(client, compte, **params) -> list[dict]:
    reponse = client.get(ANNUAIRE, params=params, headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


# Référentiel


def test_chaque_commune_a_un_centre_dans_le_pays() -> None:
    assert set(CENTRES) == set(Commune)
    for commune, centre in CENTRES.items():
        assert dans_le_pays(centre.latitude, centre.longitude), commune
        # Son propre centre la désigne.
        assert commune_la_plus_proche(centre.latitude, centre.longitude)[0] == commune


@pytest.mark.parametrize(
    ("point", "attendue"),
    [
        ((5.3200, -4.0170), Commune.PLATEAU),  # près de la cathédrale Saint-Paul
        ((5.3500, -4.0950), Commune.YOPOUGON),
        ((5.3700, -3.9600), Commune.COCODY),  # Riviera
        ((5.2614, -3.9263), Commune.PORT_BOUET),  # aéroport
        ((5.2950, -4.0050), Commune.TREICHVILLE),
        ((7.6900, -5.0300), Commune.BOUAKE),
        ((6.8200, -5.2800), Commune.YAMOUSSOUKRO),
        ((4.7500, -6.6400), Commune.SAN_PEDRO),
        ((9.4500, -5.6300), Commune.KORHOGO),
    ],
)
def test_communes_connues(point, attendue: Commune) -> None:
    assert commune_la_plus_proche(*point)[0] == attendue


def test_distance_haversine() -> None:
    plateau, bouake = CENTRES[Commune.PLATEAU], CENTRES[Commune.BOUAKE]
    a, b = (plateau.latitude, plateau.longitude), (bouake.latitude, bouake.longitude)

    assert distance_km(a, a) == 0
    assert distance_km(a, b) == pytest.approx(distance_km(b, a))
    # Abidjan – Bouaké : environ 270 km à vol d'oiseau.
    assert 260 < distance_km(a, b) < 290


# GET /geo/commune


def test_commune_la_plus_proche_sans_connexion(client) -> None:
    reponse = client.get(GEO, params={"lat": 5.3500, "lng": -4.0950})

    assert reponse.status_code == 200, reponse.text
    corps = reponse.json()
    assert corps["commune"] == "yopougon"
    assert corps["libelle"] == "Yopougon"
    assert corps["ville"] == "Abidjan"
    assert corps["dans_le_pays"] is True
    assert corps["distance_km"] == round(corps["distance_km"], 1)
    assert 0 < corps["distance_km"] < 3


def test_commune_de_l_interieur_et_hors_pays(client) -> None:
    bouake = client.get(GEO, params={"lat": 7.69, "lng": -5.03}).json()
    accra = client.get(GEO, params={"lat": 5.6037, "lng": -0.1870}).json()

    assert (bouake["commune"], bouake["libelle"], bouake["ville"]) == ("bouake", "Bouaké", None)
    assert accra["dans_le_pays"] is False
    assert accra["distance_km"] > 100


@pytest.mark.parametrize(
    "params",
    [{}, {"lat": 5.3}, {"lat": 91, "lng": -4}, {"lat": 5.3, "lng": -181}, {"lat": "x", "lng": 1}],
)
def test_coordonnees_invalides(client, params) -> None:
    assert client.get(GEO, params=params).status_code == 422


@pytest.mark.parametrize("valeur", ["nan", "inf"])
def test_coordonnees_non_finies(client, valeur: str) -> None:
    assert client.get(GEO, params={"lat": valeur, "lng": -4}).status_code == 422


# PUT /moi/position


def test_le_prestataire_donne_sa_position(client, creer_reparateur_valide, db_session) -> None:
    plombier = creer_reparateur_valide()
    assert client.get(MON_PROFIL, headers=plombier.headers).json()["position"] is None

    reponse = client.put(
        POSITION,
        json={"latitude": ATELIER[0], "longitude": ATELIER[1], "precision_m": 12},
        headers=plombier.headers,
    )

    assert reponse.status_code == 200, reponse.text
    position = reponse.json()
    assert (position["latitude"], position["longitude"]) == ATELIER
    assert position["precision_m"] == 12
    assert position["commune"] == "yopougon"
    assert position["libelle"] == "Yopougon"
    assert position["maj_le"]
    # À lui seul, sa position exacte.
    profil = client.get(MON_PROFIL, headers=plombier.headers).json()
    assert profil["position"] == position
    assert profil["position_approx"] == {"latitude": 5.349, "longitude": -4.071}
    assert profil["distance_approx"] is False
    fiche = _fiche(db_session, plombier)
    db_session.refresh(fiche)
    assert (fiche.latitude, fiche.longitude) == ATELIER


@pytest.mark.parametrize(
    "corps",
    [
        {"latitude": 48.8566, "longitude": 2.3522},  # Paris
        {"latitude": 5.6037, "longitude": -0.1870},  # Accra
        {"latitude": -4.0, "longitude": 5.3},  # inversées
    ],
)
def test_position_hors_pays_refusee(client, creer_reparateur_valide, corps) -> None:
    plombier = creer_reparateur_valide()

    reponse = client.put(POSITION, json=corps, headers=plombier.headers)

    assert reponse.status_code == 422
    assert reponse.json()["code"] == "position_hors_pays"


@pytest.mark.parametrize(
    "corps",
    [
        {"latitude": 5.3},
        {"latitude": 95, "longitude": -4},
        {"latitude": 5.3, "longitude": -4, "precision_m": -1},
        {"latitude": 5.3, "longitude": -4, "altitude": 3},
    ],
)
def test_position_mal_formee(client, creer_reparateur_valide, corps) -> None:
    plombier = creer_reparateur_valide()
    assert client.put(POSITION, json=corps, headers=plombier.headers).status_code == 422


def test_un_candidat_peut_aussi_donner_sa_position(client, creer_compte) -> None:
    candidat = creer_compte(Role.REPARATEUR)
    reponse = client.put(
        POSITION, json={"latitude": 5.36, "longitude": -3.98}, headers=candidat.headers
    )
    assert reponse.status_code == 200


# Annuaire


def test_annuaire_distance_et_position_arrondie(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    situe = creer_reparateur_valide()
    _placer(db_session, situe, ATELIER, ["yopougon"])
    sans_position = creer_reparateur_valide()  # Cocody, sa seule commune
    cliente = creer_compte(Role.CLIENT)

    lignes = _chercher(client, cliente, lat=COCODY[0], lng=COCODY[1])

    assert [ligne["id"] for ligne in lignes] == [
        str(sans_position.utilisateur.id),
        str(situe.utilisateur.id),
    ]
    proche, loin = lignes
    assert proche["distance_approx"] is True
    assert proche["position_approx"] == {"latitude": 5.36, "longitude": -3.98}
    assert proche["distance_km"] == 0.0
    assert loin["distance_approx"] is False
    assert loin["position_approx"] == {"latitude": 5.349, "longitude": -4.071}
    attendue = round(distance_km(COCODY, (5.349, -4.071)), 1)
    assert loin["distance_km"] == attendue
    assert 9 < attendue < 12


def test_annuaire_sans_point_de_depart(client, creer_compte, creer_reparateur_valide) -> None:
    creer_reparateur_valide()
    (ligne,) = _chercher(client, creer_compte(Role.CLIENT))

    assert ligne["distance_km"] is None
    assert ligne["distance_approx"] is True
    assert ligne["position_approx"] == {"latitude": 5.36, "longitude": -3.98}


def test_la_position_exacte_n_est_jamais_publiee(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    situe = creer_reparateur_valide()
    _placer(db_session, situe, ATELIER)
    cliente = creer_compte(Role.CLIENT)
    collegue = creer_reparateur_valide()

    reponses = [
        client.get(url, headers=lecteur.headers, params=params).text
        for url in (ANNUAIRE, f"{ANNUAIRE}/{situe.utilisateur.id}")
        for lecteur in (cliente, collegue)
        for params in ({}, {"lat": 5.35, "lng": -4.07})
    ]

    for texte in reponses:
        assert "5.3487" not in texte
        assert "4.0712" not in texte
        assert '"position"' not in texte
        assert "precision" not in texte
    assert "5.349" in reponses[0]


def test_tri_par_distance_puis_criteres_habituels(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    occupe = creer_reparateur_valide()
    _fiche(db_session, occupe).disponible = False
    libre = creer_reparateur_valide()
    loin = creer_reparateur_valide()
    _placer(db_session, loin, None, ["bouake"])
    cliente = creer_compte(Role.CLIENT)

    ids = [ligne["id"] for ligne in _chercher(client, cliente, lat=5.36, lng=-3.98)]

    # À égalité de distance (tous deux à Cocody), le disponible d'abord.
    assert ids == [str(c.utilisateur.id) for c in (libre, occupe, loin)]
    depuis_bouake = _chercher(client, cliente, lat=7.69, lng=-5.03)
    assert depuis_bouake[0]["id"] == str(loin.utilisateur.id)


def test_rayon(client, creer_compte, creer_reparateur_valide, db_session) -> None:
    cocody = creer_reparateur_valide()
    yopougon = creer_reparateur_valide()
    _placer(db_session, yopougon, ATELIER)
    bouake = creer_reparateur_valide()
    _placer(db_session, bouake, None, ["bouake"])
    cliente = creer_compte(Role.CLIENT)

    def ids(rayon):
        lignes = _chercher(client, cliente, lat=COCODY[0], lng=COCODY[1], rayon_km=rayon)
        return {ligne["id"] for ligne in lignes}

    assert ids(5) == {str(cocody.utilisateur.id)}
    assert ids(20) == {str(cocody.utilisateur.id), str(yopougon.utilisateur.id)}
    assert len(ids(100)) == 2


@pytest.mark.parametrize(
    "params",
    [
        {"lat": 5.36},
        {"lng": -3.98},
        {"rayon_km": 10},
        {"lat": 5.36, "lng": -3.98, "rayon_km": 0},
        {"lat": 5.36, "lng": -3.98, "rayon_km": 101},
        {"lat": 95, "lng": -3.98},
    ],
)
def test_parametres_de_distance_invalides(client, creer_compte, params) -> None:
    cliente = creer_compte(Role.CLIENT)
    assert client.get(ANNUAIRE, params=params, headers=cliente.headers).status_code == 422


def test_profil_public_avec_distance(
    client, creer_compte, creer_reparateur_valide, db_session
) -> None:
    situe = creer_reparateur_valide()
    _placer(db_session, situe, ATELIER)
    cliente = creer_compte(Role.CLIENT)
    url = f"{ANNUAIRE}/{situe.utilisateur.id}"

    sans = client.get(url, headers=cliente.headers).json()
    avec = client.get(url, params={"lat": 5.349, "lng": -4.071}, headers=cliente.headers).json()

    assert sans["distance_km"] is None
    assert avec["distance_km"] == 0.0
    assert avec["position_approx"] == {"latitude": 5.349, "longitude": -4.071}
    assert client.get(url, params={"lat": 5.3}, headers=cliente.headers).status_code == 422


# Opportunités


def _demande_a(db_session, demande: dict, point) -> None:
    db_session.execute(
        update(Demande)
        .where(Demande.id == uuid.UUID(demande["id"]))
        .values(latitude=point[0], longitude=point[1])
    )
    db_session.commit()


def test_opportunites_les_plus_proches_d_abord(
    client, creer_compte, creer_reparateur_valide, creer_demande, db_session
) -> None:
    plombier = creer_reparateur_valide()
    _placer(db_session, plombier, (5.3600, -3.9800), ["cocody", "yopougon"])
    cliente = creer_compte(Role.CLIENT)
    secret = (5.367_891_2, -3.951_234_7)
    loin = creer_demande(cliente, categorie="plomberie", commune="yopougon")
    situee = creer_demande(cliente, categorie="plomberie")
    _demande_a(db_session, situee, secret)
    centre = creer_demande(cliente, categorie="plomberie")

    reponse = client.get(OPPORTUNITES, headers=plombier.headers)

    assert reponse.status_code == 200, reponse.text
    lignes = reponse.json()
    assert [ligne["id"] for ligne in lignes] == [centre["id"], situee["id"], loin["id"]]
    assert lignes[0]["distance_km"] == 0.0
    # Calculée depuis la position arrondie à 2 décimales : jamais l'adresse.
    assert lignes[1]["distance_km"] == round(distance_km((5.36, -3.98), (5.37, -3.95)), 1)
    assert lignes[2]["distance_km"] == round(distance_km((5.36, -3.98), (5.34, -4.085)), 1)
    texte = json.dumps(lignes)
    for morceau in ("5.3678", "3.9512", "latitude", "longitude", "position"):
        assert morceau not in texte


def test_opportunites_sans_position_depuis_sa_premiere_commune(
    client, creer_compte, creer_reparateur_valide, creer_demande
) -> None:
    plombier = creer_reparateur_valide()
    creer_demande(creer_compte(Role.CLIENT), categorie="plomberie")

    (ligne,) = client.get(OPPORTUNITES, headers=plombier.headers).json()

    assert ligne["distance_km"] == 0.0
