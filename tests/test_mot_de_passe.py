"""Connexion par mot de passe, blocage après plusieurs échecs, mot de passe oublié."""

from datetime import timedelta

import pytest
from sqlalchemy import select, update

from app.core.horloge import maintenant
from app.core.securite import hacher_mot_de_passe, verifier_mot_de_passe
from app.modules.auth.models import CodeOtp, SessionUtilisateur
from app.modules.comptes.models import Role, Utilisateur
from tests.test_connexion import EMAIL, MOT_DE_PASSE, demander, inscription, verifier


def inscrire(client, courriel) -> dict:
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]
    reponse = client.post("/api/v1/auth/inscription", json=inscription(jeton))
    assert reponse.status_code == 201
    return reponse.json()


def connecter(client, mot_de_passe: str = MOT_DE_PASSE, email: str = EMAIL):
    return client.post(
        "/api/v1/auth/connexion", json={"email": email, "mot_de_passe": mot_de_passe}
    )


def permettre_un_nouveau_code(db_session) -> None:
    db_session.execute(update(CodeOtp).values(cree_le=CodeOtp.cree_le - timedelta(minutes=2)))
    db_session.commit()


def test_empreinte_scrypt() -> None:
    empreinte = hacher_mot_de_passe("Lagune2026")
    assert empreinte.startswith("scrypt$") and "Lagune2026" not in empreinte
    assert verifier_mot_de_passe("Lagune2026", empreinte)
    assert not verifier_mot_de_passe("lagune2026", empreinte)
    assert not verifier_mot_de_passe("Lagune2026", None)
    # Sel aléatoire : deux empreintes du même mot de passe diffèrent.
    assert hacher_mot_de_passe("Lagune2026") != empreinte


def test_inscription_puis_connexion_par_mot_de_passe(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    utilisateur = db_session.scalar(select(Utilisateur).where(Utilisateur.email == EMAIL))
    assert utilisateur.mot_de_passe and MOT_DE_PASSE not in utilisateur.mot_de_passe

    reponse = connecter(client)
    assert reponse.status_code == 200
    jeton = reponse.json()["jeton"]
    moi = client.get("/api/v1/moi", headers={"Authorization": f"Bearer {jeton}"})
    assert moi.status_code == 200 and moi.json()["utilisateur"]["email"] == EMAIL


@pytest.mark.parametrize("mot_de_passe", ["court1", "sanschiffre", "12345678", ""])
def test_mot_de_passe_trop_faible_refuse(client, courriel, mot_de_passe) -> None:
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]
    corps = inscription(jeton, mot_de_passe=mot_de_passe)
    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 422


def test_meme_reponse_compte_inconnu_ou_mauvais_mot_de_passe(client, courriel) -> None:
    inscrire(client, courriel)
    inconnu = connecter(client, email="personne@exemple.ci")
    mauvais = connecter(client, mot_de_passe="Mauvais2026")
    assert inconnu.status_code == mauvais.status_code == 401
    assert inconnu.json() == mauvais.json()
    assert mauvais.json()["code"] == "identifiants_invalides"


def test_blocage_apres_plusieurs_echecs(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    for _ in range(5):
        assert connecter(client, mot_de_passe="Mauvais2026").status_code == 401
    # Même le bon mot de passe est refusé pendant le blocage.
    bloque = connecter(client)
    assert bloque.status_code == 429
    assert bloque.json()["code"] == "compte_bloque"
    assert int(bloque.headers["Retry-After"]) > 0

    db_session.execute(
        update(Utilisateur).values(bloque_jusqu_au=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()
    assert connecter(client).status_code == 200


def test_un_succes_remet_les_echecs_a_zero(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    for _ in range(4):
        connecter(client, mot_de_passe="Mauvais2026")
    assert connecter(client).status_code == 200
    for _ in range(4):
        connecter(client, mot_de_passe="Mauvais2026")
    assert connecter(client).status_code == 200


def test_compte_sans_mot_de_passe_ne_se_connecte_pas(client, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    reponse = connecter(client, email=compte.utilisateur.email)
    assert reponse.status_code == 401


def test_mot_de_passe_oublie(client, courriel, db_session) -> None:
    ancienne = inscrire(client, courriel)["jeton"]
    permettre_un_nouveau_code(db_session)
    demander(client)
    corps = {"email": EMAIL, "code": courriel.dernier_code(), "mot_de_passe": "Nouveau2027"}
    reponse = client.post("/api/v1/auth/mot-de-passe", json=corps)
    assert reponse.status_code == 200

    # L'ancien mot de passe ne sert plus, le nouveau oui ; les autres sessions sont fermées.
    assert connecter(client).status_code == 401
    assert connecter(client, mot_de_passe="Nouveau2027").status_code == 200
    entete = {"Authorization": f"Bearer {ancienne}"}
    assert client.get("/api/v1/moi", headers=entete).status_code == 401
    # Le code ne sert qu'une fois.
    assert client.post("/api/v1/auth/mot-de-passe", json=corps).status_code == 400


def test_mot_de_passe_oublie_debloque_le_compte(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    for _ in range(5):
        connecter(client, mot_de_passe="Mauvais2026")
    permettre_un_nouveau_code(db_session)
    demander(client)
    corps = {"email": EMAIL, "code": courriel.dernier_code(), "mot_de_passe": "Nouveau2027"}
    assert client.post("/api/v1/auth/mot-de-passe", json=corps).status_code == 200
    assert connecter(client, mot_de_passe="Nouveau2027").status_code == 200


def test_mot_de_passe_oublie_mauvais_code(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    permettre_un_nouveau_code(db_session)
    demander(client)
    code = f"{(int(courriel.dernier_code()) + 1) % 1_000_000:06d}"
    corps = {"email": EMAIL, "code": code, "mot_de_passe": "Nouveau2027"}
    assert client.post("/api/v1/auth/mot-de-passe", json=corps).status_code == 400
    assert connecter(client).status_code == 200


def test_mot_de_passe_oublie_adresse_sans_compte(client, courriel) -> None:
    demander(client, "inconnu@exemple.ci")
    corps = {
        "email": "inconnu@exemple.ci",
        "code": courriel.dernier_code(),
        "mot_de_passe": "Nouveau2027",
    }
    reponse = client.post("/api/v1/auth/mot-de-passe", json=corps)
    assert reponse.status_code == 404


def test_sessions_toujours_ouvertes_apres_connexion(client, courriel, db_session) -> None:
    inscrire(client, courriel)
    connecter(client)
    ouvertes = db_session.scalars(
        select(SessionUtilisateur).where(SessionUtilisateur.revoquee_le.is_(None))
    ).all()
    assert len(ouvertes) == 2
