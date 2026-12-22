"""Limites d'envoi des codes, ménage des données périmées, en-têtes et sites autorisés."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select, update

from app.core.config import Settings, get_settings
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.securite import empreinte_adresse
from app.main import create_app
from app.modules.auth import service
from app.modules.auth.models import CodeOtp, SessionUtilisateur
from app.modules.comptes.models import Role


@pytest.fixture
def limites(monkeypatch):
    """Change une limite le temps d'un test."""

    def changer(**valeurs) -> None:
        for nom, valeur in valeurs.items():
            monkeypatch.setattr(get_settings(), nom, valeur)

    return changer


def email(rang: int) -> str:
    return f"personne{rang}@exemple.ci"


def vieillir(db, duree: timedelta) -> None:
    db.execute(update(CodeOtp).values(cree_le=CodeOtp.cree_le - duree))
    db.commit()


def refus(db, courriel, adresse_mail: str, adresse: str | None) -> ErreurMetier | None:
    try:
        service.demander_code(db, courriel, adresse_mail, adresse)
    except ErreurMetier as erreur:
        db.rollback()
        return erreur
    return None


# Limite par adresse


def test_limite_par_adresse_quel_que_soit_le_email(db_session, courriel, limites) -> None:
    limites(otp_max_par_ip_par_heure=3)
    for rang in range(3):
        assert refus(db_session, courriel, email(rang), "41.207.1.1") is None

    erreur = refus(db_session, courriel, email(3), "41.207.1.1")

    assert (erreur.statut, erreur.code) == (429, "trop_de_demandes")
    assert 3500 < int(erreur.headers["Retry-After"]) <= 3600
    assert len(courriel.messages) == 3
    # Une autre adresse n'est pas concernée, et l'attente finit.
    assert refus(db_session, courriel, email(4), "41.207.1.2") is None
    vieillir(db_session, timedelta(hours=1))
    assert refus(db_session, courriel, email(3), "41.207.1.1") is None


def test_ladresse_est_transmise_et_jamais_gardee_en_clair(client, courriel, db_session) -> None:
    reponse = client.post("/api/v1/auth/code", json={"email": email(1)})

    assert reponse.status_code == 202
    origine = db_session.scalar(select(CodeOtp.origine))
    # Le client de test se présente sous le nom « testclient ».
    assert origine == empreinte_adresse("testclient")
    assert "testclient" not in origine


@pytest.mark.parametrize(
    ("premiere", "seconde", "identiques"),
    [
        ("41.207.1.1", "41.207.1.2", False),
        # Un appareil dispose de tout un réseau IPv6 /64.
        ("2001:db8:1:2::1", "2001:db8:1:2:ffff::9", True),
        ("2001:db8:1:2::1", "2001:db8:1:3::1", False),
        ("::ffff:41.207.1.1", "41.207.1.1", True),
    ],
)
def test_adresses_comptees_ensemble(premiere, seconde, identiques) -> None:
    assert (empreinte_adresse(premiere) == empreinte_adresse(seconde)) is identiques


# Limite par jour


def test_limite_par_jour_et_par_email(db_session, courriel) -> None:
    maximum = get_settings().otp_max_par_jour
    for _ in range(maximum):
        assert refus(db_session, courriel, email(1), None) is None
        vieillir(db_session, timedelta(hours=2))

    erreur = refus(db_session, courriel, email(1), None)

    # Le premier envoi remonte à 20 heures : il reste 4 heures à attendre.
    assert erreur.code == "trop_de_demandes"
    assert 4 * 3600 - 100 < int(erreur.headers["Retry-After"]) <= 4 * 3600
    assert refus(db_session, courriel, email(2), None) is None
    vieillir(db_session, timedelta(hours=4))
    assert refus(db_session, courriel, email(1), None) is None


# Ménage


def test_purge_des_codes_perimes(db_session, courriel) -> None:
    refus(db_session, courriel, email(1), None)
    vieillir(db_session, timedelta(days=3))
    refus(db_session, courriel, email(2), None)

    assert service.purger(db_session).traites == 1

    assert db_session.scalars(select(CodeOtp.email)).all() == [email(2)]


def test_purge_des_connexions_perimees(client, db_session, creer_compte) -> None:
    comptes = [creer_compte(Role.OPERATEUR) for _ in range(5)]
    ancien = maintenant() - timedelta(days=8)
    recent = maintenant() - timedelta(days=1)

    def modifier(rang: int, **valeurs) -> None:
        db_session.execute(
            update(SessionUtilisateur)
            .where(SessionUtilisateur.utilisateur_id == comptes[rang].utilisateur.id)
            .values(**valeurs)
        )

    modifier(1, expire_le=ancien)
    modifier(2, revoquee_le=ancien)
    # Gardées une semaine après leur fin, pour pouvoir enquêter.
    modifier(3, expire_le=recent)
    modifier(4, revoquee_le=recent)
    db_session.commit()

    assert service.purger(db_session).traites == 2

    nombre = db_session.scalar(select(func.count()).select_from(SessionUtilisateur))
    assert nombre == 3
    assert client.get("/api/v1/moi", headers=comptes[0].headers).status_code == 200


# En-têtes


@pytest.mark.parametrize("chemin", ["/api/v1/health", "/api/v1/moi", "/api/v1/inconnu"])
def test_entetes_de_securite_sur_toutes_les_reponses(client, chemin) -> None:
    entetes = client.get(chemin).headers

    assert entetes["X-Content-Type-Options"] == "nosniff"
    assert entetes["X-Frame-Options"] == "DENY"
    assert entetes["Referrer-Policy"] == "no-referrer"
    assert entetes["Cache-Control"] == "no-store"


def test_une_photo_reste_en_cache_chez_celui_qui_la_vue(dossier_prix) -> None:
    piece = dossier_prix.ajouter_photo()

    reponse = dossier_prix.http.get(
        f"/api/v1/pieces-jointes/{piece}/contenu", headers=dossier_prix.cliente.headers
    )

    assert reponse.headers.get_list("Cache-Control") == ["private, max-age=86400"]
    assert reponse.headers.get_list("X-Content-Type-Options") == ["nosniff"]


# Sites autorisés (CORS)

SITE = "https://app.barachap.ci"


@pytest.fixture
def application(monkeypatch):
    def creer(origines: str) -> TestClient:
        monkeypatch.setenv("CORS_ORIGINES", origines)
        get_settings.cache_clear()
        return TestClient(create_app())

    yield creer
    get_settings.cache_clear()


def preflight(client: TestClient, origine: str):
    entetes = {
        "Origin": origine,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
    }
    return client.options("/api/v1/demandes", headers=entetes)


def test_les_sites_declares_peuvent_appeler(application) -> None:
    client = application(f"{SITE}, http://localhost:5173")

    for origine in (SITE, "http://localhost:5173"):
        reponse = preflight(client, origine)
        assert reponse.status_code == 200
        assert reponse.headers["Access-Control-Allow-Origin"] == origine
    # Le site lit l'attente imposée par la limite des codes de connexion.
    reponse = client.get("/api/v1/moi", headers={"Origin": SITE})
    assert reponse.headers["Access-Control-Expose-Headers"] == "Retry-After"
    assert "Access-Control-Allow-Credentials" not in reponse.headers


def test_un_refus_pour_taille_reste_lisible_par_le_site(application) -> None:
    client = application(SITE)
    corps = b"x" * (get_settings().taille_max_requete + 1)

    reponse = client.post("/api/v1/auth/code", content=corps, headers={"Origin": SITE})

    assert reponse.status_code == 413
    assert reponse.headers["Access-Control-Allow-Origin"] == SITE


@pytest.mark.parametrize("origines", ["", SITE])
def test_les_autres_sites_sont_ecartes(application, origines) -> None:
    client = application(origines)

    reponse = preflight(client, "https://pirate.example")

    assert "Access-Control-Allow-Origin" not in reponse.headers


def reglages(**valeurs) -> Settings:
    base = {
        "database_url": "postgresql+psycopg://x@localhost/x",
        "secret_key": "s" * 32,
        "cle_chiffrement": "A" * 43 + "=",
    }
    return Settings(_env_file=None, **base, **valeurs)


@pytest.mark.parametrize(
    "origines", ["*", "app.barachap.ci", "https://app.barachap.ci/", "https://*.barachap.ci"]
)
def test_origine_mal_ecrite_refusee_au_demarrage(origines) -> None:
    with pytest.raises(ValidationError, match="CORS_ORIGINES"):
        reglages(cors_origines=origines)


def test_https_obligatoire_en_production() -> None:
    assert reglages(environment="dev", cors_origines="http://localhost:3000")
    with pytest.raises(ValidationError, match="https"):
        reglages(environment="prod", cors_origines="http://app.barachap.ci")


# Session glissante


def _session_de(db_session, compte) -> SessionUtilisateur:
    return db_session.scalar(
        select(SessionUtilisateur).where(SessionUtilisateur.utilisateur_id == compte.utilisateur.id)
    )


def _vieillir(db_session, compte, **valeurs) -> None:
    db_session.execute(
        update(SessionUtilisateur)
        .where(SessionUtilisateur.utilisateur_id == compte.utilisateur.id)
        .values(**valeurs)
    )
    db_session.commit()


def test_une_session_utilisee_reste_ouverte(client, db_session, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    # Connecté il y a 25 jours : sans prolongation, il resterait 5 jours.
    _vieillir(
        db_session,
        compte,
        cree_le=maintenant() - timedelta(days=25),
        expire_le=maintenant() + timedelta(days=5),
    )

    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 200

    db_session.expire_all()
    restant = _session_de(db_session, compte).expire_le - maintenant()
    assert timedelta(days=29) < restant <= timedelta(days=30)


def test_la_prolongation_ne_depasse_pas_la_duree_maximale(client, db_session, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    maximum = get_settings().session_duree_max_jours
    cree = maintenant() - timedelta(days=maximum - 3)
    _vieillir(db_session, compte, cree_le=cree, expire_le=maintenant() + timedelta(hours=1))

    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 200

    db_session.expire_all()
    assert _session_de(db_session, compte).expire_le == cree + timedelta(days=maximum)


def test_une_session_echue_ne_se_prolonge_pas(client, db_session, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    _vieillir(db_session, compte, expire_le=maintenant() - timedelta(minutes=1))

    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401
