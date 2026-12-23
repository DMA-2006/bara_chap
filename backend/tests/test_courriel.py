"""Envoi des codes par SMTP : le choix de l'expéditeur, le message, le chiffrement."""

import re
import smtplib

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.errors import ErreurMetier
from app.modules.auth.courriel import (
    CompteSmtp,
    CourrielConsole,
    CourrielSmtp,
    envoi_pour,
)
from app.modules.auth.modele_courriel import en_html


def reglages(**valeurs) -> Settings:
    base = {
        "environment": "dev",
        "database_url": "postgresql+psycopg://x@localhost/x",
        "secret_key": "s" * 32,
        "cle_chiffrement": "A" * 43 + "=",
    }
    return Settings(_env_file=None, **{**base, **valeurs})


def smtp(**valeurs) -> CourrielSmtp:
    r = reglages(**valeurs)
    return CourrielSmtp(CompteSmtp.depuis_les_reglages(r), r.contact_aide)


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

    def close(self) -> None:
        self.appels.append(("fermeture",))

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
    envoi = smtp(
        smtp_hote="smtp.exemple.ci",
        smtp_utilisateur="barachap",
        smtp_mot_de_passe="secret-smtp",
        courriel_expediteur="BARA'CHAP <code@exemple.ci>",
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
    assert "123456" in serveur.message.get_body(("plain",)).get_content()


def test_le_message_part_en_texte_et_en_html(faux_smtp) -> None:
    envoi = smtp(smtp_hote="smtp.exemple.ci")

    envoi.envoyer("awa@exemple.ci", "BARA'CHAP : votre code de connexion", "Code :\n\n123456")

    message = faux_smtp.instances[0].message
    assert message.get_body(("plain",)).get_content().strip() == "Code :\n\n123456"
    html = message.get_body(("html",)).get_content()
    assert "123456" in re.sub(r"<[^>]+>", "", html)
    assert "Votre code de connexion" in html


def test_le_code_a_son_encadre_et_les_phrases_non() -> None:
    html = en_html("BARA'CHAP : code", "Voici votre code :\n\n123456\n\nIl expire bientôt.")

    assert "Votre code</div>" in html
    # Une tuile par chiffre, sans espace entre elles : copier le code le rend entier.
    assert "123456" in re.sub(r"<[^>]+>", "", html)
    assert ">Voici votre code :</p>" in html
    # Un nombre noyé dans une phrase n'est pas un code.
    assert "Votre code</div>" not in en_html("Sujet", "Il reste 15000 F à régler.")


def test_le_texte_est_echappe_dans_le_html() -> None:
    html = en_html("<b>Sujet</b>", "<script>alert(1)</script>\nligne <i>2</i>")

    assert "<script>" not in html
    assert "<b>Sujet" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;<br>ligne &lt;i&gt;2&lt;/i&gt;" in html


def test_le_bloc_daide_napparait_que_si_un_contact_est_configure() -> None:
    sans = en_html("Sujet", "Texte")
    avec = en_html("Sujet", "Texte", "WhatsApp : 07 00 00 00 00")

    assert "Besoin d'aide" not in sans
    assert "Besoin d'aide ?</strong>WhatsApp : 07 00 00 00 00" in avec
    assert "Besoin d'aide" not in en_html("Sujet", "Texte", "   ")


def test_le_contact_daide_est_echappe() -> None:
    html = en_html("Sujet", "Texte", "<script>x</script>")

    assert "<script>" not in html
    assert "&lt;script&gt;x&lt;/script&gt;" in html


def test_le_contact_daide_configure_se_retrouve_dans_le_message(faux_smtp) -> None:
    envoi = smtp(smtp_hote="smtp.exemple.ci", contact_aide="Appelez le 07 00 00 00 00")

    envoi.envoyer("awa@exemple.ci", "Sujet", "Texte")

    html = faux_smtp.instances[0].message.get_body(("html",)).get_content()
    assert "Appelez le 07 00 00 00 00" in html
    # La version texte reste celle de l'application, sans ajout.
    assert "Appelez" not in faux_smtp.instances[0].message.get_body(("plain",)).get_content()


def test_le_html_ne_charge_rien_et_ne_contient_aucun_lien() -> None:
    html = en_html("BARA'CHAP : facture à régler", "Texte\n\n123456")

    for interdit in ("http", "href=", "<script", "url("):
        assert interdit not in html
    # Chaque image est désignée dans le message lui-même.
    sources = re.findall(r'src="([^"]*)"', html)
    assert 'src="cid:logo@barachap"' in html
    assert all(source.startswith("cid:") for source in sources)


@pytest.mark.parametrize(
    ("texte", "aide", "attendues"),
    [
        ("Texte", "", {"logo", "icone-cloche"}),
        ("Code :\n\n123456", "Appelez-nous", {"logo", "icone-cadenas", "icone-aide"}),
    ],
)
def test_les_images_affichees_voyagent_dans_le_message(
    faux_smtp, texte: str, aide: str, attendues: set[str]
) -> None:
    envoi = smtp(smtp_hote="smtp.exemple.ci", contact_aide=aide)

    envoi.envoyer("awa@exemple.ci", "Sujet", texte)

    message = faux_smtp.instances[0].message
    images = [p for p in message.walk() if p.get_content_type() == "image/png"]
    etapes = {"icone-devis", "icone-artisan", "icone-garantie"}
    assert {p["Content-ID"] for p in images} == {f"<{n}@barachap>" for n in attendues | etapes}
    assert all(p.get_content_disposition() == "inline" for p in images)
    assert all(p.get_content().startswith(b"\x89PNG") for p in images)
    # Aucune image désignée ne manque, aucune n'est jointe pour rien.
    html = message.get_body(("html",)).get_content()
    assert set(re.findall(r"cid:([\w@-]+)", html)) == {p["Content-ID"][1:-1] for p in images}
    # Les versions texte et HTML restent celles que le client de messagerie choisit.
    assert message.get_content_type() == "multipart/alternative"
    assert message.get_body(("plain",)).get_content().strip() == texte


def test_aucun_emoji_dans_le_message() -> None:
    html = en_html("BARA'CHAP : code", "Code :\n\n123456", "Appelez-nous")

    assert not [c for c in html if ord(c) >= 0x2190]


def test_ssl_direct_sans_starttls(faux_smtp) -> None:
    envoi = smtp(smtp_hote="smtp.exemple.ci", smtp_port=465, smtp_securite="ssl")

    envoi.envoyer("awa@exemple.ci", "Sujet", "Texte")

    serveur = faux_smtp.instances[0]
    assert serveur.ssl
    assert ("starttls",) not in serveur.appels
    # Pas d'identifiant configuré : pas d'authentification.
    assert not any(appel[0] == "login" for appel in serveur.appels)


def test_serveur_local_de_test_sans_chiffrement(faux_smtp) -> None:
    envoi = smtp(smtp_hote="localhost", smtp_port=1025, smtp_securite="aucune")

    envoi.envoyer("awa@exemple.ci", "Sujet", "Texte")

    assert faux_smtp.instances[0].appels == [("connexion", "localhost", 1025, 10)]


def test_un_serveur_configure_est_utilise(monkeypatch, db_session) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(smtp_hote="smtp.exemple.ci")
    )

    assert isinstance(envoi_pour(db_session), CourrielSmtp)


def test_sans_serveur_les_codes_sapfichent_en_developpement(monkeypatch, db_session) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(environment="dev")
    )

    assert isinstance(envoi_pour(db_session), CourrielConsole)


def test_sans_serveur_aucun_envoi_en_production(monkeypatch, db_session) -> None:
    monkeypatch.setattr(
        "app.modules.auth.courriel.get_settings", lambda: reglages(environment="prod")
    )

    envoi = envoi_pour(db_session)
    with pytest.raises(ErreurMetier) as erreur:
        envoi.envoyer("awa@exemple.ci", "Sujet", "Votre code est 123456")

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
