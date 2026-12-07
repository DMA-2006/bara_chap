"""Envoi des codes par SMTP : le choix de l'expéditeur, le message, le chiffrement."""

import smtplib

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import ErreurMetier
from app.modules.auth.courriel import (
    CourrielConsole,
    CourrielSmtp,
    get_envoi_courriel,
)


def reglages(**valeurs) -> Settings:
    base = {
        "environment": "dev",
        "database_url": "postgresql+psycopg://x@localhost/x",
        "secret_key": "s" * 32,
        "cle_chiffrement": "A" * 43 + "=",
    }
    return Settings(_env_file=None, **{**base, **valeurs})


class FauxSmtp:
    """Remplace smtplib : note ce qui se passe, n'ouvre aucune connexion."""

    instances: list["FauxSmtp"] = []

    def __init__(self, hote, port, timeout=None, context=None) -> None:
        self.appels: list[tuple] = [("connexion", hote, port, timeout)]
        self.ssl = context is not None
        self.message = None
        FauxSmtp.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *_) -> None:
        return None

    def starttls(self, context=None) -> None:
        self.appels.append(("starttls",))

    def login(self, utilisateur, mot_de_passe) -> None:
        self.appels.append(("login", utilisateur, mot_de_passe))

    def send_message(self, message) -> None:
        self.message = message


@pytest.fixture
def faux_smtp(monkeypatch):
    FauxSmtp.instances = []
    monkeypatch.setattr(smtplib, "SMTP", FauxSmtp)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FauxSmtp)
    return FauxSmtp


def test_starttls_puis_identification_puis_envoi(faux_smtp) -> None:
    envoi = CourrielSmtp(
        reglages(
            smtp_hote="smtp.exemple.ci",
            smtp_utilisateur="barachap",
            smtp_mot_de_passe="secret-smtp",
            courriel_expediteur="BARA'CHAP <code@exemple.ci>",
        )
    )

    envoi.envoyer("awa@exemple.ci", "Votre code", "Votre code est 123456.")

    serveur = faux_smtp.instances[0]
    assert serveur.appels == [
        ("connexion", "smtp.exemple.ci", 587, 10),
        ("starttls",),
        ("login", "barachap", "secret-smtp"),
    ]
    assert serveur.message["To"] == "awa@exemple.ci"
    assert serveur.message["From"] == "BARA'CHAP <code@exemple.ci>"
    assert serveur.message["Subject"] == "Votre code"
    assert "123456" in serveur.message.get_content()


def test_ssl_direct_sans_starttls(faux_smtp) -> None:
    envoi = CourrielSmtp(reglages(smtp_hote="smtp.exemple.ci", smtp_port=465, smtp_securite="ssl"))

    envoi.envoyer("awa@exemple.ci", "Sujet", "Texte")

    serveur = faux_smtp.instances[0]
    assert serveur.ssl
    assert ("starttls",) not in serveur.appels
    # Pas d'identifiant configuré : pas d'authentification.
    assert not any(appel[0] == "login" for appel in serveur.appels)


def test_serveur_local_de_test_sans_chiffrement(faux_smtp) -> None:
    envoi = CourrielSmtp(reglages(smtp_hote="localhost", smtp_port=1025, smtp_securite="aucune"))

    envoi.envoyer("awa@exemple.ci", "Sujet", "Texte")

    assert faux_smtp.instances[0].appels == [("connexion", "localhost", 1025, 10)]


def test_un_serveur_configure_est_utilise(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(smtp_hote="smtp.exemple.ci")
    )

    assert isinstance(get_envoi_courriel(), CourrielSmtp)


def test_sans_serveur_les_codes_sapfichent_en_developpement(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(environment="dev")
    )

    assert isinstance(get_envoi_courriel(), CourrielConsole)


def test_sans_serveur_aucun_envoi_en_production(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(environment="prod")
    )

    with pytest.raises(ErreurMetier) as erreur:
        get_envoi_courriel()

    assert (erreur.value.statut, erreur.value.code) == (503, "courriel_indisponible")


def test_la_console_ne_sert_quen_developpement(caplog) -> None:
    with caplog.at_level("WARNING"):
        CourrielConsole().envoyer("awa@exemple.ci", "Sujet", "Votre code est 123456")

    assert "123456" in caplog.text


def test_pas_de_chiffrement_en_production() -> None:
    assert reglages(environment="dev", smtp_hote="localhost", smtp_securite="aucune")
    with pytest.raises(ValidationError, match="SMTP_SECURITE"):
        reglages(environment="prod", smtp_hote="smtp.exemple.ci", smtp_securite="aucune")


def test_le_mot_de_passe_nest_pas_affiche() -> None:
    assert "secret-smtp" not in repr(reglages(smtp_mot_de_passe="secret-smtp"))
