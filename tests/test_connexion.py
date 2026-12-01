from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.horloge import maintenant
from app.main import app
from app.modules.auth.models import CodeOtp, SessionUtilisateur
from app.modules.auth.sms import get_envoi_sms
from app.modules.comptes.models import Role, Utilisateur

TELEPHONE = "+2250700112233"
ENTREPRISE = {
    "nom": "Restaurant du Lac",
    "commune": "marcory",
    "adresse": "Boulevard de Marseille",
    "contact_facturation": "gerant@exemple.ci",
}


def demander(client: TestClient, telephone: str = TELEPHONE):
    return client.post("/api/v1/auth/code", json={"telephone": telephone})


def verifier(client: TestClient, code: str, telephone: str = TELEPHONE):
    return client.post("/api/v1/auth/verifier", json={"telephone": telephone, "code": code})


def faux_code(code: str) -> str:
    return f"{(int(code) + 1) % 1_000_000:06d}"


def vieillir_les_codes(db: Session, duree: timedelta) -> None:
    db.execute(update(CodeOtp).values(cree_le=CodeOtp.cree_le - duree))
    db.commit()


def test_inscription_complete_dun_client(client, sms, db_session) -> None:
    assert demander(client, "07 00 11 22 33").status_code == 202
    assert sms.messages[-1][0] == TELEPHONE

    reponse = verifier(client, sms.dernier_code())
    assert reponse.status_code == 200
    assert reponse.json()["inscription_requise"] is True
    jeton_inscription = reponse.json()["jeton_inscription"]

    corps = {
        "jeton_inscription": jeton_inscription,
        "nom": "Awa Koné",
        "entreprise": {**ENTREPRISE, "fonction": "gérante"},
    }
    reponse = client.post("/api/v1/auth/inscription", json=corps)
    assert reponse.status_code == 201
    assert reponse.json()["utilisateur"]["role"] == "client"
    assert reponse.json()["utilisateur"]["telephone"] == TELEPHONE

    headers = {"Authorization": f"Bearer {reponse.json()['jeton']}"}
    moi = client.get("/api/v1/moi", headers=headers).json()
    assert moi["entreprise"]["nom"] == "Restaurant du Lac"
    assert "plafond_encours" not in moi["entreprise"]

    # Le jeton d'inscription ne sert qu'une fois.
    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 401


@pytest.mark.parametrize(
    "ajout",
    [{"role": "admin"}, {"telephone": "+2250799999999"}],
    ids=["choisir son role", "choisir un autre numero"],
)
def test_inscription_refuse_les_champs_reserves(client, sms, db_session, ajout) -> None:
    demander(client)
    jeton = verifier(client, sms.dernier_code()).json()["jeton_inscription"]
    corps = {"jeton_inscription": jeton, "nom": "X", "entreprise": ENTREPRISE, **ajout}

    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 422
    assert db_session.scalar(select(Utilisateur)) is None


def test_jeton_dinscription_expire(client, sms, db_session) -> None:
    demander(client)
    jeton = verifier(client, sms.dernier_code()).json()["jeton_inscription"]
    db_session.execute(
        update(CodeOtp).values(inscription_expire_le=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()

    corps = {"jeton_inscription": jeton, "nom": "X", "entreprise": ENTREPRISE}
    reponse = client.post("/api/v1/auth/inscription", json=corps)

    assert reponse.status_code == 401
    assert reponse.json()["code"] == "inscription_expiree"


def test_compte_existant_se_connecte(client, sms, creer_compte) -> None:
    compte = creer_compte(Role.OPERATEUR)
    demander(client, compte.utilisateur.telephone)

    reponse = verifier(client, sms.dernier_code(), compte.utilisateur.telephone)

    assert reponse.status_code == 200
    assert reponse.json()["inscription_requise"] is False
    assert reponse.json()["utilisateur"]["role"] == "operateur"


def test_la_demande_de_code_ne_revele_pas_les_comptes(client, sms, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)

    connu = demander(client, compte.utilisateur.telephone)
    inconnu = demander(client, TELEPHONE)

    assert (connu.status_code, connu.json()) == (inconnu.status_code, inconnu.json())


def test_ni_le_code_ni_les_jetons_ne_sont_stockes_en_clair(client, sms, db_session) -> None:
    demander(client)
    code = sms.dernier_code()
    jeton = verifier(client, code).json()["jeton_inscription"]
    corps = {"jeton_inscription": jeton, "nom": "X", "entreprise": ENTREPRISE}
    session = client.post("/api/v1/auth/inscription", json=corps).json()["jeton"]

    ligne = db_session.scalar(select(CodeOtp))
    assert code not in ligne.empreinte
    assert db_session.scalar(select(SessionUtilisateur)).empreinte != session


def test_cinq_essais_puis_meme_le_bon_code_est_refuse(client, sms) -> None:
    demander(client)
    code = sms.dernier_code()

    for _ in range(5):
        assert verifier(client, faux_code(code)).json()["code"] == "code_invalide"
    reponse = verifier(client, code)

    assert reponse.status_code == 429
    assert reponse.json()["code"] == "trop_d_essais"


def test_cinquieme_essai_encore_accepte(client, sms) -> None:
    demander(client)
    code = sms.dernier_code()
    for _ in range(4):
        verifier(client, faux_code(code))

    assert verifier(client, code).status_code == 200


def test_code_expire(client, sms, db_session) -> None:
    demander(client)
    db_session.execute(update(CodeOtp).values(expire_le=maintenant() - timedelta(seconds=1)))
    db_session.commit()

    assert verifier(client, sms.dernier_code()).status_code == 400


def test_code_utilisable_une_seule_fois(client, sms) -> None:
    demander(client)
    code = sms.dernier_code()

    assert verifier(client, code).status_code == 200
    assert verifier(client, code).status_code == 400


def test_code_lie_a_son_numero(client, sms) -> None:
    demander(client)

    assert verifier(client, sms.dernier_code(), "+2250500000000").status_code == 400


def test_nouveau_code_annule_le_precedent(client, sms, db_session) -> None:
    demander(client)
    ancien = sms.dernier_code()
    vieillir_les_codes(db_session, timedelta(minutes=2))
    demander(client)
    # Une chance sur un million que les deux codes soient identiques.
    if ancien != sms.dernier_code():
        assert verifier(client, ancien).status_code == 400

    assert verifier(client, sms.dernier_code()).status_code == 200


def test_delai_minimal_entre_deux_envois(client, sms) -> None:
    demander(client)

    reponse = demander(client)

    assert reponse.status_code == 429
    assert 1 <= int(reponse.headers["Retry-After"]) <= 60
    assert len(sms.messages) == 1


def test_limite_horaire(client, sms, db_session) -> None:
    for _ in range(get_settings().otp_max_par_heure):
        assert demander(client).status_code == 202
        vieillir_les_codes(db_session, timedelta(minutes=2))

    assert demander(client).status_code == 429
    # Une heure plus tard, le numéro peut de nouveau recevoir un code.
    vieillir_les_codes(db_session, timedelta(hours=1))
    assert demander(client).status_code == 202


def test_echec_denvoi_ne_bloque_pas_la_tentative_suivante(client, sms) -> None:
    class SmsEnPanne:
        def envoyer(self, telephone: str, message: str) -> None:
            raise ConnectionError("fournisseur injoignable")

    app.dependency_overrides[get_envoi_sms] = SmsEnPanne
    assert demander(client).status_code == 503

    app.dependency_overrides[get_envoi_sms] = lambda: sms
    assert demander(client).status_code == 202


def test_aucun_code_dans_les_journaux_en_production(monkeypatch, client, db_session) -> None:
    monkeypatch.setenv("ENVIRONMENT", "prod")
    get_settings.cache_clear()
    try:
        reponse = demander(client)
    finally:
        get_settings.cache_clear()

    assert reponse.status_code == 503
    assert db_session.scalar(select(CodeOtp)) is None


@pytest.mark.parametrize("telephone", ["+33612345678", "2700000000", "070011223", "abc"])
def test_numeros_refuses(client, sms, telephone) -> None:
    assert demander(client, telephone).status_code == 422
    assert sms.messages == []


def test_deconnexion_invalide_le_jeton(client, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)

    assert client.post("/api/v1/auth/deconnexion", headers=compte.headers).status_code == 204

    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401


def test_session_expiree(client, creer_compte, db_session) -> None:
    compte = creer_compte(Role.CLIENT)
    db_session.execute(
        update(SessionUtilisateur).values(expire_le=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()

    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401


def test_desactivation_coupe_lacces(client, sms, creer_compte) -> None:
    admin = creer_compte(Role.ADMIN)
    cible = creer_compte(Role.OPERATEUR)
    url = f"/api/v1/admin/utilisateurs/{cible.utilisateur.id}"

    assert client.patch(url, json={"actif": False}, headers=admin.headers).status_code == 200
    assert client.get("/api/v1/moi", headers=cible.headers).status_code == 401
    demander(client, cible.utilisateur.telephone)
    reponse = verifier(client, sms.dernier_code(), cible.utilisateur.telephone)
    assert reponse.status_code == 403

    # La réactivation ne ressuscite pas les anciennes sessions.
    client.patch(url, json={"actif": True}, headers=admin.headers)
    assert client.get("/api/v1/moi", headers=cible.headers).status_code == 401
