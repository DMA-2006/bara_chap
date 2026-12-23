"""Cloisonnement : aucune route d'une demande ne s'ouvre à un autre client ou prestataire.

Le dossier va jusqu'à la facture : devis, paiements, intervention, photos et messages
existent. Chaque route du client est appelée par des intrus avec un corps valide, pour que le
refus vienne bien du contrôle d'accès et pas de la validation.
"""

import re
import uuid

import pytest

from app.modules.comptes.models import Role
from app.modules.opportunites.service import masquer_coordonnees
from tests.prix import photo
from tests.terrain import LIEU, DossierTerrain
from tests.test_droits import DROITS

AUTRE = uuid.uuid4()


def _photo() -> dict:
    return {"fichier": ("panne.jpg", photo(), "image/jpeg")}


def _envoi() -> dict:
    return {"cle_envoi": str(uuid.uuid4())}


# Chemin relatif à /demandes/{demande_id} : arguments de la requête.
ROUTES_DU_CLIENT = {
    ("GET", ""): {},
    ("POST", "/annuler"): {"json": {"motif": "Plus besoin"}},
    ("GET", "/annulation"): {},
    ("GET", "/localisation"): {},
    ("PUT", "/localisation"): {"json": LIEU},
    ("GET", "/pieces-jointes"): {},
    ("POST", "/pieces-jointes"): {"data": _envoi, "files": _photo},
    ("GET", "/messages"): {},
    ("POST", "/messages"): {"json": lambda: {**_envoi(), "contenu": "Bonjour"}},
    ("POST", "/messages/fichier"): {"data": _envoi, "files": _photo},
    ("GET", "/diagnostics"): {},
    ("POST", "/diagnostics/{diagnostic_id}/accepter"): {},
    ("POST", "/diagnostics/{diagnostic_id}/refuser"): {},
    ("GET", "/diagnostics/{diagnostic_id}/photo-reparateur"): {},
    ("GET", "/devis"): {},
    ("POST", "/devis/{devis_id}/accepter"): {},
    ("POST", "/devis/{devis_id}/refuser"): {"json": {"motif": "Trop cher"}},
    ("GET", "/paiements"): {},
    ("GET", "/intervention"): {},
    ("GET", "/intervention/photo-reparateur"): {},
    ("GET", "/suivi"): {},
    ("POST", "/valider"): {},
    ("GET", "/facture"): {},
    ("POST", "/litige"): {"json": {"motif": "Travail mal fait"}},
    ("GET", "/garantie"): {},
    ("POST", "/garantie"): {"json": {"description": "La fuite est revenue"}},
}


def test_chaque_route_du_client_sur_une_demande_est_couverte() -> None:
    """Une nouvelle route ouverte au client sur une demande doit rejoindre la liste."""
    prefixe = "/demandes/{demande_id}"
    attendues = {
        (methode, chemin.removeprefix(prefixe))
        for (methode, chemin), roles in DROITS.items()
        if chemin.startswith(prefixe) and Role.CLIENT in roles
    }
    assert attendues == set(ROUTES_DU_CLIENT)


@pytest.fixture
def facture(terrain: DossierTerrain) -> DossierTerrain:
    terrain.facturee()
    return terrain


def _appeler(d: DossierTerrain, compte, methode: str, chemin: str, options: dict):
    devis_id = d.devis()[0]["id"]
    url = d.base + chemin.format(devis_id=devis_id, diagnostic_id=AUTRE)
    arguments = {nom: valeur() if callable(valeur) else valeur for nom, valeur in options.items()}
    return d.http.request(methode, url, headers=compte.headers, **arguments)


def _etat(d: DossierTerrain) -> tuple:
    messages = d.http.get(f"{d.base}/messages", headers=d.operateur.headers).json()
    pieces = d.http.get(f"{d.base}/pieces-jointes", headers=d.operateur.headers).json()
    return d.demande()["statut"], len(d.journal()), len(messages), len(pieces)


@pytest.mark.parametrize(("methode", "chemin"), sorted(ROUTES_DU_CLIENT))
def test_un_client_d_une_autre_entreprise_ne_touche_a_rien(
    facture: DossierTerrain, creer_compte, methode: str, chemin: str
) -> None:
    d = facture
    intrus = creer_compte(Role.CLIENT)
    avant = _etat(d)

    reponse = _appeler(d, intrus, methode, chemin, ROUTES_DU_CLIENT[(methode, chemin)])

    assert reponse.status_code == 404, reponse.text
    assert _etat(d) == avant


def test_le_prestataire_de_la_mission_devenu_client_n_a_pas_la_vue_client(
    facture: DossierTerrain,
) -> None:
    """Client de sa propre entreprise, il reste un prestataire pour cette demande."""
    d = facture
    devenir = d.http.post(
        "/api/v1/moi/client",
        json={"commune": "cocody", "adresse": "Rue des Fleurs"},
        headers=d.premier.headers,
    )
    assert devenir.status_code == 201, devenir.text

    for (methode, chemin), options in ROUTES_DU_CLIENT.items():
        if chemin.startswith("/messages"):
            continue  # son fil de prestataire : voir test_echanges.py
        reponse = _appeler(d, d.premier, methode, chemin, options)
        assert reponse.status_code == 404, (methode, chemin, reponse.text)


def test_fichiers_du_dossier_inaccessibles_aux_intrus(
    facture: DossierTerrain, creer_compte, creer_reparateur_valide
) -> None:
    d = facture
    pieces = d.http.get(f"{d.base}/pieces-jointes", headers=d.operateur.headers).json()
    assert pieces
    intrus = [creer_compte(Role.CLIENT), creer_reparateur_valide(), d.second]

    for piece in pieces:
        for compte in intrus:
            assert d.telecharger(compte, piece["id"]) == 404


def test_fichier_servi_avec_des_entetes_surs(dossier_prix) -> None:
    piece = dossier_prix.ajouter_photo()

    reponse = dossier_prix.http.get(
        f"/api/v1/pieces-jointes/{piece}/contenu", headers=dossier_prix.cliente.headers
    )

    assert reponse.headers["Content-Type"] == "image/jpeg"
    assert reponse.headers["Content-Disposition"] == 'inline; filename="fichier.jpg"'
    assert reponse.headers["X-Content-Type-Options"] == "nosniff"
    # Ouvert directement, le fichier n'a ni script ni origine.
    assert "sandbox" in reponse.headers["Content-Security-Policy"]


def test_note_vocale_telechargee_et_non_ouverte(dossier_prix) -> None:
    d = dossier_prix
    ogg = b"OggS" + bytes(200)
    envoi = d.http.post(
        f"{d.base}/pieces-jointes",
        data=_envoi(),
        files={"fichier": ("note.html", ogg, "text/html")},
        headers=d.cliente.headers,
    )
    assert envoi.status_code == 201, envoi.text

    reponse = d.http.get(
        f"/api/v1/pieces-jointes/{envoi.json()['id']}/contenu", headers=d.cliente.headers
    )

    assert reponse.headers["Content-Type"] == "audio/ogg"
    assert reponse.headers["Content-Disposition"] == 'attachment; filename="fichier.ogg"'


@pytest.mark.parametrize(
    "texte",
    [
        "Appelez le 07 07 12 34 56",
        "Mon numéro : (+225) 07-07-12-34-56",
        "Joignable au 07 . 07 . 12 . 34 . 56",
        "Sur WhatsApp wa.me/2250707123456",
        "Écrire à awa @ exemple . ci",
        "Écrire à awa(at)exemple.ci",
    ],
)
def test_coordonnees_masquees_dans_les_besoins_publies(texte: str) -> None:
    masque = masquer_coordonnees(texte)

    assert not re.search(r"\d{2}\D{0,3}\d{2}\D{0,3}\d{2}\D{0,3}\d{2}", masque)
    assert "exemple" not in masque


def test_les_mesures_ordinaires_restent_lisibles() -> None:
    texte = "Fuite depuis 2 jours, tuyau de 20 mm au 3e étage, 12 bars"

    assert masquer_coordonnees(texte) == texte
