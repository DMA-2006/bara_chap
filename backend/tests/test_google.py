"""« Continuer avec Google » : vérification du jeton, connexion, inscription, rattachement.

Jamais d'appel à Google : les jetons sont signés avec des clés RSA créées pour les tests.
"""

import base64
import json
import time
from datetime import timedelta

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from sqlalchemy import select, update

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.main import app
from app.modules.auth import google
from app.modules.auth.google import ClesGoogle, get_cles_google, verifier_jeton
from app.modules.auth.models import IdentiteGoogle, InscriptionGoogle, SessionUtilisateur
from app.modules.comptes.models import Role, Utilisateur

CLIENT_ID = "1234-essai.apps.googleusercontent.com"
CLE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
AUTRE_CLE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
GMAIL = "awa.kone@gmail.com"


def _b64(octets: bytes) -> str:
    return base64.urlsafe_b64encode(octets).rstrip(b"=").decode()


def _entier(nombre: int) -> str:
    return _b64(nombre.to_bytes((nombre.bit_length() + 7) // 8, "big"))


def jwks(*paires: tuple[str, rsa.RSAPrivateKey]) -> bytes:
    cles = []
    for kid, cle in paires:
        nombres = cle.public_key().public_numbers()
        cles.append({"kty": "RSA", "kid": kid, "n": _entier(nombres.n), "e": _entier(nombres.e)})
    return json.dumps({"keys": cles}).encode()


def jeton(
    cle: rsa.RSAPrivateKey = CLE, kid: str = "cle-1", entete: dict | None = None, **revendications
) -> str:
    instant = int(time.time())
    charge = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "110169484474386276334",
        "email": GMAIL,
        "email_verified": True,
        "name": "Awa Koné",
        "iat": instant,
        "exp": instant + 3600,
        **revendications,
    }
    tete = _b64(json.dumps(entete or {"alg": "RS256", "kid": kid, "typ": "JWT"}).encode())
    corps = _b64(json.dumps(charge).encode())
    signature = cle.sign(f"{tete}.{corps}".encode(), padding.PKCS1v15(), hashes.SHA256())
    return f"{tete}.{corps}.{_b64(signature)}"


class FauxGoogle:
    """Remplace le téléchargement des clés publiques ; compte les appels."""

    def __init__(self, contenu: bytes, cache_control: str = "public, max-age=3600") -> None:
        self.contenu = contenu
        self.cache_control = cache_control
        self.appels = 0
        self.en_panne = False

    def __call__(self) -> tuple[bytes, str]:
        self.appels += 1
        if self.en_panne:
            raise OSError("réseau coupé")
        return self.contenu, self.cache_control


class Horloge:
    def __init__(self) -> None:
        self.instant = 1000.0

    def __call__(self) -> float:
        return self.instant


@pytest.fixture
def google_actif(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "google_client_id", CLIENT_ID)
    cles = ClesGoogle(telecharger=FauxGoogle(jwks(("cle-1", CLE))))
    app.dependency_overrides[get_cles_google] = lambda: cles
    return cles


def continuer(client, credential: str):
    return client.post("/api/v1/auth/google", json={"credential": credential})


def creer_compte_avec(http, jeton_inscription: str, **champs):
    corps = {
        "jeton_inscription": jeton_inscription,
        "type_compte": "particulier",
        "nom": "Awa Koné",
        "telephone": "0707070707",
        "mot_de_passe": "Lagune2026",
        "code_secret": "2580",
        "client": True,
        "commune": "cocody",
        "adresse": "Riviera 2",
        **champs,
    }
    return http.post("/api/v1/auth/creer-compte", json=corps)


def compte_existant(db_session, email: str = GMAIL, actif: bool = True) -> Utilisateur:
    utilisateur = Utilisateur(
        email=email, telephone="+2250700000001", nom="Awa", role=Role.CLIENT, actif=actif
    )
    db_session.add(utilisateur)
    db_session.commit()
    return utilisateur


# --- Configuration ---------------------------------------------------------------------------


def test_sans_identifiant_google_la_route_repond_404(client, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    reponse = continuer(client, jeton())
    assert reponse.status_code == 404
    assert reponse.json()["code"] == "google_non_configure"


def test_identifiant_google_mal_forme_refuse_au_demarrage(monkeypatch) -> None:
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "pas-un-identifiant")
    with pytest.raises(ValueError, match="GOOGLE_CLIENT_ID"):
        type(get_settings())()


# --- Inscription -----------------------------------------------------------------------------


def test_nouvelle_adresse_inscription_sans_code(client, google_actif, courriel, db_session) -> None:
    reponse = continuer(client, jeton(email="Awa.Kone@Gmail.com"))
    assert reponse.status_code == 200, reponse.text
    corps = reponse.json()
    assert corps["inscription_requise"] is True
    assert (corps["email"], corps["nom"]) == (GMAIL, "Awa Koné")
    # Aucun code e-mail : Google a vérifié l'adresse.
    assert courriel.messages == []

    creation = creer_compte_avec(client, corps["jeton_inscription"])
    assert creation.status_code == 201, creation.text
    assert creation.json()["utilisateur"]["email"] == GMAIL
    lien = db_session.scalar(select(IdentiteGoogle))
    assert lien.sub == "110169484474386276334"
    assert lien.utilisateur_id.hex == creation.json()["utilisateur"]["id"].replace("-", "")

    # Le jeton d'inscription ne sert qu'une fois.
    assert creer_compte_avec(client, corps["jeton_inscription"]).status_code == 401
    # La fois suivante, Google connecte directement.
    suivante = continuer(client, jeton())
    assert suivante.status_code == 200
    assert suivante.json()["inscription_requise"] is False
    assert suivante.json()["utilisateur"]["email"] == GMAIL


def test_ladresse_vient_du_jeton_jamais_du_navigateur(client, google_actif, db_session) -> None:
    corps = continuer(client, jeton()).json()
    # Un champ « email » ajouté au corps est refusé : il ne peut pas remplacer l'adresse.
    refus = creer_compte_avec(client, corps["jeton_inscription"], email="autre@exemple.ci")
    assert refus.status_code == 422
    assert (
        creer_compte_avec(client, corps["jeton_inscription"]).json()["utilisateur"]["email"]
        == GMAIL
    )


def test_jeton_dinscription_google_expire(client, google_actif, db_session) -> None:
    corps = continuer(client, jeton()).json()
    db_session.execute(
        update(InscriptionGoogle).values(expire_le=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()
    reponse = creer_compte_avec(client, corps["jeton_inscription"])
    assert reponse.status_code == 401
    assert reponse.json()["code"] == "inscription_expiree"


def test_inscription_prestataire_par_google(client, google_actif, db_session) -> None:
    corps = continuer(client, jeton()).json()
    reponse = creer_compte_avec(
        client,
        corps["jeton_inscription"],
        client=False,
        prestataire=True,
        metiers=["plomberie"],
        communes=["cocody"],
    )
    assert reponse.status_code == 201, reponse.text
    assert db_session.scalar(select(IdentiteGoogle)) is not None


# --- Connexion d'un compte existant ----------------------------------------------------------


def test_compte_gmail_existant_connecte_et_rattache(client, google_actif, db_session) -> None:
    utilisateur = compte_existant(db_session)
    reponse = continuer(client, jeton())
    assert reponse.status_code == 200
    assert reponse.json()["utilisateur"]["id"] == str(utilisateur.id)
    entete = {"Authorization": f"Bearer {reponse.json()['jeton']}"}
    assert client.get("/api/v1/moi", headers=entete).status_code == 200
    assert db_session.get(IdentiteGoogle, utilisateur.id).sub == "110169484474386276334"

    # Adresse changée chez Google : le compte reste reconnu par son identifiant.
    autre = continuer(client, jeton(email="nouvelle.adresse@gmail.com"))
    assert autre.json()["utilisateur"]["id"] == str(utilisateur.id)


def test_adresse_hors_gmail_non_rattachee(client, google_actif, db_session) -> None:
    compte_existant(db_session, email="awa@exemple.ci")
    reponse = continuer(client, jeton(email="awa@exemple.ci"))
    assert reponse.status_code == 409
    assert reponse.json()["code"] == "google_non_rattachable"
    assert db_session.scalar(select(IdentiteGoogle)) is None


def test_adresse_dun_domaine_google_workspace_rattachee(client, google_actif, db_session) -> None:
    compte_existant(db_session, email="awa@exemple.ci")
    reponse = continuer(client, jeton(email="awa@exemple.ci", hd="exemple.ci"))
    assert reponse.status_code == 200


def test_compte_deja_lie_a_un_autre_compte_google(client, google_actif, db_session) -> None:
    utilisateur = compte_existant(db_session)
    db_session.add(IdentiteGoogle(utilisateur_id=utilisateur.id, sub="autre", email=GMAIL))
    db_session.commit()
    reponse = continuer(client, jeton())
    assert reponse.status_code == 409
    assert reponse.json()["code"] == "google_deja_lie"


def test_compte_desactive_refuse(client, google_actif, db_session) -> None:
    compte_existant(db_session, actif=False)
    reponse = continuer(client, jeton())
    assert reponse.status_code == 403
    assert reponse.json()["code"] == "compte_desactive"
    assert db_session.scalar(select(SessionUtilisateur)) is None


# --- Jetons refusés --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "credential",
    [
        jeton(cle=AUTRE_CLE),
        jeton(aud="autre-client.apps.googleusercontent.com"),
        jeton(iss="https://pirate.exemple"),
        jeton(exp=int(time.time()) - 3600),
        jeton(iat=int(time.time()) + 3600),
        jeton(email_verified=False),
        jeton(email_verified="false"),
        jeton(email="pas-une-adresse"),
        jeton(sub=""),
        jeton(kid="cle-inconnue"),
        jeton(entete={"alg": "HS256", "kid": "cle-1"}),
        jeton(entete={"alg": "none", "kid": "cle-1"}),
        jeton(entete={"alg": "RS256"}),
        "a.b.c" + "x" * 20,
        "pas.un-jeton-du-tout-mais-assez-long",
    ],
)
def test_jeton_invalide_refuse(client, google_actif, credential: str) -> None:
    reponse = continuer(client, credential)
    assert reponse.status_code == 401
    assert reponse.json()["code"] == "jeton_google_invalide"


def test_signature_retouchee_refusee(client, google_actif) -> None:
    tete, corps, signature = jeton().split(".")
    charge = json.loads(base64.urlsafe_b64decode(corps + "=="))
    charge["email"] = "pirate@gmail.com"
    retouche = _b64(json.dumps(charge).encode())
    assert continuer(client, f"{tete}.{retouche}.{signature}").status_code == 401


def test_corps_trop_long_ou_champ_en_trop(client, google_actif) -> None:
    assert continuer(client, "x" * 5000).status_code == 422
    corps = {"credential": jeton(), "email": GMAIL}
    assert client.post("/api/v1/auth/google", json=corps).status_code == 422


# --- Clés publiques de Google ----------------------------------------------------------------


def test_les_cles_sont_gardees_le_temps_indique_par_google() -> None:
    faux, horloge = FauxGoogle(jwks(("cle-1", CLE)), "public, max-age=600"), Horloge()
    cles = ClesGoogle(telecharger=faux, horloge=horloge)
    for _ in range(3):
        verifier_jeton(jeton(), CLIENT_ID, cles, time.time())
    assert faux.appels == 1
    horloge.instant += 601
    verifier_jeton(jeton(), CLIENT_ID, cles, time.time())
    assert faux.appels == 2


def test_une_cle_inconnue_recharge_au_plus_toutes_les_5_minutes() -> None:
    faux, horloge = FauxGoogle(jwks(("cle-1", CLE))), Horloge()
    cles = ClesGoogle(telecharger=faux, horloge=horloge)
    cles.cle("cle-1")
    # Google a changé de clé : la nouvelle est chargée…
    faux.contenu = jwks(("cle-1", CLE), ("cle-2", AUTRE_CLE))
    horloge.instant += google.DELAI_RAFRAICHISSEMENT
    verifier_jeton(jeton(cle=AUTRE_CLE, kid="cle-2"), CLIENT_ID, cles, time.time())
    assert faux.appels == 2
    # … mais des clés inventées ne font pas marteler Google.
    for numero in range(10):
        with pytest.raises(ErreurMetier):
            cles.cle(f"inventee-{numero}")
    assert faux.appels == 2


def test_google_injoignable() -> None:
    faux, horloge = FauxGoogle(jwks(("cle-1", CLE))), Horloge()
    faux.en_panne = True
    with pytest.raises(ErreurMetier) as refus:
        ClesGoogle(telecharger=faux, horloge=horloge).cle("cle-1")
    assert refus.value.statut == 503

    # Déjà chargées, les clés restent utilisables pendant une panne.
    faux.en_panne = False
    cles = ClesGoogle(telecharger=faux, horloge=horloge)
    cles.cle("cle-1")
    faux.en_panne = True
    horloge.instant += 7200
    assert cles.cle("cle-1") is not None


@pytest.mark.parametrize(
    ("entete", "duree"),
    [
        ("public, max-age=19845, must-revalidate", 19845),
        ("", google.DUREE_CLES_PAR_DEFAUT),
        ("max-age=1", google.DUREE_CLES_MIN),
        ("max-age=99999999", google.DUREE_CLES_MAX),
    ],
)
def test_duree_de_cache(entete: str, duree: int) -> None:
    assert google.duree_de_cache(entete) == duree


def test_cle_publique_au_format_pem_ignoree() -> None:
    # Seules les clés RSA du jeu JWKS comptent.
    pem = CLE.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    contenu = json.dumps({"keys": [{"kty": "EC", "kid": "x"}], "pem": pem.decode()}).encode()
    assert google.lire_les_cles(contenu) == {}
