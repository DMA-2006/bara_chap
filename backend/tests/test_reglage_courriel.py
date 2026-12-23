"""L'administrateur règle le compte d'envoi des e-mails depuis l'application."""

import smtplib

import pytest
from sqlalchemy import select

from app.modules.auth.courriel import CourrielSmtp, envoi_pour
from app.modules.auth.models import ReglageCourriel
from app.modules.comptes.models import Role

URL = "/api/v1/admin/courriel"
GMAIL = {
    "fournisseur": "gmail",
    "utilisateur": "BaraChap.CI@gmail.com",
    "mot_de_passe": "abcd efgh ijkl mnop",
}


class FauxServeur:
    """Remplace smtplib : retient les connexions, refuse un mot de passe donné."""

    connexions: list[tuple] = []
    envois: list = []
    refuse: str | None = None
    injoignable = False

    def __init__(self, hote, port, timeout=None, context=None) -> None:
        if FauxServeur.injoignable:
            raise OSError("injoignable")
        self.hote, self.port = hote, port

    def __enter__(self):
        return self

    def __exit__(self, *_) -> None:
        return None

    def close(self) -> None:
        return None

    def starttls(self, context=None) -> None:
        return None

    def login(self, utilisateur, mot_de_passe) -> None:
        if mot_de_passe == FauxServeur.refuse:
            raise smtplib.SMTPAuthenticationError(535, b"refus")
        FauxServeur.connexions.append((self.hote, self.port, utilisateur, mot_de_passe))

    def send_message(self, message) -> None:
        FauxServeur.envois.append(message)


@pytest.fixture
def serveur(monkeypatch):
    FauxServeur.connexions, FauxServeur.envois = [], []
    FauxServeur.refuse, FauxServeur.injoignable = None, False
    monkeypatch.setattr(smtplib, "SMTP", FauxServeur)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FauxServeur)
    return FauxServeur


@pytest.fixture
def admin(creer_compte):
    return creer_compte(Role.ADMIN)


def test_rien_de_regle_au_depart(client, admin) -> None:
    reponse = client.get(URL, headers=admin.headers)
    assert reponse.status_code == 200
    assert reponse.json()["source"] in {"aucune", "serveur"}


def test_gmail_se_regle_avec_une_adresse_et_un_mot_de_passe(
    client, admin, serveur, db_session
) -> None:
    reponse = client.put(URL, json=GMAIL, headers=admin.headers)

    assert reponse.status_code == 200
    lu = reponse.json()
    assert lu["source"] == "administration"
    assert (lu["hote"], lu["port"], lu["securite"]) == ("smtp.gmail.com", 587, "starttls")
    assert lu["expediteur_adresse"] == "barachap.ci@gmail.com"
    assert "mot_de_passe" not in lu
    # La connexion a été vérifiée avant d'enregistrer ; espaces du mot de passe retirés.
    assert serveur.connexions == [
        ("smtp.gmail.com", 587, "barachap.ci@gmail.com", "abcdefghijklmnop")
    ]
    reglage = db_session.scalar(select(ReglageCourriel))
    assert b"abcdefghijklmnop" not in reglage.mot_de_passe


def test_les_e_mails_partent_du_compte_regle(client, admin, serveur, db_session) -> None:
    client.put(URL, json=GMAIL, headers=admin.headers)

    envoi = envoi_pour(db_session)
    assert isinstance(envoi, CourrielSmtp)
    envoi.envoyer("awa@exemple.ci", "BARA'CHAP : test", "Bonjour")
    message = serveur.envois[-1]
    assert message["From"] == "BARA'CHAP <barachap.ci@gmail.com>"


def test_mot_de_passe_refuse_rien_n_est_enregistre(client, admin, serveur, db_session) -> None:
    serveur.refuse = "abcdefghijklmnop"
    reponse = client.put(URL, json=GMAIL, headers=admin.headers)

    assert reponse.status_code == 400
    assert reponse.json()["code"] == "identifiants_refuses"
    assert db_session.scalar(select(ReglageCourriel)) is None


def test_serveur_injoignable(client, admin, serveur) -> None:
    serveur.injoignable = True
    reponse = client.put(URL, json=GMAIL, headers=admin.headers)
    assert reponse.status_code == 502


def test_mot_de_passe_garde_si_laisse_vide(client, admin, serveur) -> None:
    client.put(URL, json=GMAIL, headers=admin.headers)
    reponse = client.put(
        URL,
        json={**GMAIL, "mot_de_passe": "", "expediteur_nom": "Équipe BARA'CHAP"},
        headers=admin.headers,
    )
    assert reponse.status_code == 200
    assert reponse.json()["expediteur_nom"] == "Équipe BARA'CHAP"
    assert serveur.connexions[-1][3] == "abcdefghijklmnop"


def test_premier_reglage_sans_mot_de_passe_refuse(client, admin, serveur) -> None:
    reponse = client.put(URL, json={**GMAIL, "mot_de_passe": ""}, headers=admin.headers)
    assert reponse.status_code == 400


def test_autre_serveur_exige_hote_port_securite(client, admin, serveur) -> None:
    corps = {"fournisseur": "autre", "utilisateur": "envoi", "mot_de_passe": "x"}
    assert client.put(URL, json=corps, headers=admin.headers).status_code == 422
    corps |= {
        "hote": "mail.exemple.ci",
        "port": 465,
        "securite": "ssl",
        "expediteur_adresse": "ne-pas-repondre@exemple.ci",
    }
    reponse = client.put(URL, json=corps, headers=admin.headers)
    assert reponse.status_code == 200
    assert reponse.json()["expediteur_adresse"] == "ne-pas-repondre@exemple.ci"


def test_e_mail_de_test(client, admin, serveur, db_session) -> None:
    client.put(URL, json=GMAIL, headers=admin.headers)
    # Le client de test remplace l'envoi des routes par une boîte en mémoire ; l'essai, lui,
    # passe par le vrai compte réglé.
    reponse = client.post(
        URL + "/test", json={"destinataire": "awa@exemple.ci"}, headers=admin.headers
    )
    assert reponse.status_code == 202
    assert serveur.envois[-1]["To"] == "awa@exemple.ci"
