"""PUT /moi/mot-de-passe : changer son mot de passe une fois connecté."""

from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.horloge import maintenant
from app.core.securite import hacher_mot_de_passe, verifier_mot_de_passe
from app.modules.auth.models import SessionUtilisateur
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes.models import Role

ROUTE = "/api/v1/moi/mot-de-passe"
ANCIEN, NOUVEAU = "Lagune2026", "Plateau2027"


@pytest.fixture
def compte(creer_compte, db_session):
    compte = creer_compte(Role.CLIENT)
    compte.utilisateur.mot_de_passe = hacher_mot_de_passe(ANCIEN)
    db_session.commit()
    return compte


def autre_session(db_session, compte) -> dict:
    jeton = ouvrir_session(db_session, compte.utilisateur.id)
    db_session.commit()
    return {"Authorization": f"Bearer {jeton}"}


def changer(client, compte, **corps):
    return client.put(
        ROUTE, json={"ancien": ANCIEN, "nouveau": NOUVEAU, **corps}, headers=compte.headers
    )


def test_change_et_ferme_les_autres_sessions(client, compte, db_session) -> None:
    autre = autre_session(db_session, compte)
    assert changer(client, compte).status_code == 204

    db_session.refresh(compte.utilisateur)
    assert verifier_mot_de_passe(NOUVEAU, compte.utilisateur.mot_de_passe)
    # La session courante reste ouverte, les autres sont fermées.
    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 200
    assert client.get("/api/v1/moi", headers=autre).status_code == 401
    connexion = {"email": compte.utilisateur.email, "mot_de_passe": NOUVEAU}
    assert client.post("/api/v1/auth/connexion", json=connexion).status_code == 200


def test_ancien_faux_refuse_puis_blocage(client, compte, db_session) -> None:
    autre = autre_session(db_session, compte)
    for _ in range(5):
        reponse = changer(client, compte, ancien="Mauvais2026")
        assert reponse.status_code == 403
        assert reponse.json()["code"] == "mot_de_passe_incorrect"
    bloque = changer(client, compte)
    assert bloque.status_code == 429
    assert bloque.json()["code"] == "compte_bloque"
    db_session.refresh(compte.utilisateur)
    assert verifier_mot_de_passe(ANCIEN, compte.utilisateur.mot_de_passe)
    assert client.get("/api/v1/moi", headers=autre).status_code == 200


def test_ancien_obligatoire_quand_le_compte_en_a_un(client, compte) -> None:
    reponse = client.put(ROUTE, json={"nouveau": NOUVEAU}, headers=compte.headers)
    assert reponse.status_code == 422
    assert reponse.json()["code"] == "ancien_mot_de_passe_requis"


@pytest.mark.parametrize("nouveau", ["court1", "sanschiffre", "12345678"])
def test_memes_regles_qua_linscription(client, compte, nouveau: str) -> None:
    assert changer(client, compte, nouveau=nouveau).status_code == 422


def test_champ_inconnu_refuse(client, compte) -> None:
    assert changer(client, compte, email="autre@exemple.ci").status_code == 422


def test_premier_mot_de_passe_avec_une_session_recente(client, creer_compte, db_session) -> None:
    compte = creer_compte(Role.CLIENT)  # sans mot de passe, connexion à l'instant
    reponse = client.put(ROUTE, json={"nouveau": NOUVEAU}, headers=compte.headers)
    assert reponse.status_code == 204
    db_session.refresh(compte.utilisateur)
    assert verifier_mot_de_passe(NOUVEAU, compte.utilisateur.mot_de_passe)


def test_premier_mot_de_passe_refuse_avec_une_vieille_session(
    client, creer_compte, db_session
) -> None:
    compte = creer_compte(Role.CLIENT)
    db_session.execute(
        update(SessionUtilisateur).values(cree_le=maintenant() - timedelta(minutes=11))
    )
    db_session.commit()
    reponse = client.put(ROUTE, json={"nouveau": NOUVEAU}, headers=compte.headers)
    assert reponse.status_code == 403
    assert reponse.json()["code"] == "reconnexion_requise"
    db_session.refresh(compte.utilisateur)
    assert compte.utilisateur.mot_de_passe is None


def test_connexion_requise(client) -> None:
    assert client.put(ROUTE, json={"ancien": ANCIEN, "nouveau": NOUVEAU}).status_code == 401
