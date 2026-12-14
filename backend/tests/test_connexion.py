from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.horloge import maintenant
from app.main import app
from app.modules.auth.courriel import get_envoi_courriel
from app.modules.auth.models import CodeOtp, SessionUtilisateur
from app.modules.comptes.models import Role, Utilisateur

EMAIL = "awa.kone@exemple.ci"
TELEPHONE = "+2250700112233"
MOT_DE_PASSE = "Lagune2026"
ENTREPRISE = {
    "nom": "Restaurant du Lac",
    "commune": "marcory",
    "adresse": "Boulevard de Marseille",
    "contact_facturation": "gerant@exemple.ci",
}


def demander(client: TestClient, email: str = EMAIL):
    return client.post("/api/v1/auth/code", json={"email": email})


def verifier(client: TestClient, code: str, email: str = EMAIL):
    return client.post("/api/v1/auth/verifier", json={"email": email, "code": code})


def inscription(jeton: str, **ajout) -> dict:
    return {
        "jeton_inscription": jeton,
        "nom": "Awa Koné",
        "telephone": "07 00 11 22 33",
        "mot_de_passe": MOT_DE_PASSE,
        "entreprise": ENTREPRISE,
        **ajout,
    }


def faux_code(code: str) -> str:
    return f"{(int(code) + 1) % 1_000_000:06d}"


def vieillir_les_codes(db: Session, duree: timedelta) -> None:
    db.execute(update(CodeOtp).values(cree_le=CodeOtp.cree_le - duree))
    db.commit()


def test_inscription_complete_dun_client(client, courriel, db_session) -> None:
    # Majuscules et espaces : c'est la même adresse.
    assert demander(client, "  Awa.Kone@Exemple.CI ").status_code == 202
    assert courriel.messages[-1][0] == EMAIL

    reponse = verifier(client, courriel.dernier_code())
    assert reponse.status_code == 200
    assert reponse.json()["inscription_requise"] is True
    jeton_inscription = reponse.json()["jeton_inscription"]

    corps = inscription(jeton_inscription, entreprise={**ENTREPRISE, "fonction": "gérante"})
    reponse = client.post("/api/v1/auth/inscription", json=corps)
    assert reponse.status_code == 201
    utilisateur = reponse.json()["utilisateur"]
    assert utilisateur["role"] == "client"
    assert (utilisateur["email"], utilisateur["telephone"]) == (EMAIL, TELEPHONE)

    headers = {"Authorization": f"Bearer {reponse.json()['jeton']}"}
    moi = client.get("/api/v1/moi", headers=headers).json()
    assert moi["entreprise"]["nom"] == "Restaurant du Lac"
    assert "plafond_encours" not in moi["entreprise"]

    # Le jeton d'inscription ne sert qu'une fois.
    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 401


@pytest.mark.parametrize(
    "ajout",
    [{"role": "admin"}, {"email": "autre@exemple.ci"}],
    ids=["choisir son role", "choisir une autre adresse"],
)
def test_inscription_refuse_les_champs_reserves(client, courriel, db_session, ajout) -> None:
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]

    corps = inscription(jeton, **ajout)

    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 422
    assert db_session.scalar(select(Utilisateur)) is None


def test_inscription_sans_telephone_refusee(client, courriel, db_session) -> None:
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]
    corps = inscription(jeton)
    del corps["telephone"]

    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 422
    assert db_session.scalar(select(Utilisateur)) is None


def test_deux_comptes_peuvent_partager_un_telephone(client, courriel, creer_compte) -> None:
    # Le téléphone est un contact déclaré, pas un identifiant : une famille, un atelier.
    existant = creer_compte(Role.CLIENT)
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]
    corps = inscription(jeton, telephone=existant.utilisateur.telephone)

    assert client.post("/api/v1/auth/inscription", json=corps).status_code == 201


def test_jeton_dinscription_expire(client, courriel, db_session) -> None:
    demander(client)
    jeton = verifier(client, courriel.dernier_code()).json()["jeton_inscription"]
    db_session.execute(
        update(CodeOtp).values(inscription_expire_le=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()

    reponse = client.post("/api/v1/auth/inscription", json=inscription(jeton))

    assert reponse.status_code == 401
    assert reponse.json()["code"] == "inscription_expiree"


def test_compte_existant_se_connecte(client, courriel, creer_compte) -> None:
    compte = creer_compte(Role.OPERATEUR)
    demander(client, compte.utilisateur.email)

    reponse = verifier(client, courriel.dernier_code(), compte.utilisateur.email)

    assert reponse.status_code == 200
    assert reponse.json()["inscription_requise"] is False
    assert reponse.json()["utilisateur"]["role"] == "operateur"


def test_la_demande_de_code_ne_revele_pas_les_comptes(client, courriel, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)

    connu = demander(client, compte.utilisateur.email)
    inconnu = demander(client, EMAIL)

    assert (connu.status_code, connu.json()) == (inconnu.status_code, inconnu.json())


def test_ni_le_code_ni_les_jetons_ne_sont_stockes_en_clair(client, courriel, db_session) -> None:
    demander(client)
    code = courriel.dernier_code()
    jeton = verifier(client, code).json()["jeton_inscription"]
    session = client.post("/api/v1/auth/inscription", json=inscription(jeton)).json()["jeton"]

    ligne = db_session.scalar(select(CodeOtp))
    assert code not in ligne.empreinte
    assert db_session.scalar(select(SessionUtilisateur)).empreinte != session


def test_cinq_essais_puis_meme_le_bon_code_est_refuse(client, courriel) -> None:
    demander(client)
    code = courriel.dernier_code()

    for _ in range(5):
        assert verifier(client, faux_code(code)).json()["code"] == "code_invalide"
    reponse = verifier(client, code)

    assert reponse.status_code == 429
    assert reponse.json()["code"] == "trop_d_essais"


def test_cinquieme_essai_encore_accepte(client, courriel) -> None:
    demander(client)
    code = courriel.dernier_code()
    for _ in range(4):
        verifier(client, faux_code(code))

    assert verifier(client, code).status_code == 200


def test_code_expire(client, courriel, db_session) -> None:
    demander(client)
    db_session.execute(update(CodeOtp).values(expire_le=maintenant() - timedelta(seconds=1)))
    db_session.commit()

    assert verifier(client, courriel.dernier_code()).status_code == 400


def test_code_utilisable_une_seule_fois(client, courriel) -> None:
    demander(client)
    code = courriel.dernier_code()

    assert verifier(client, code).status_code == 200
    assert verifier(client, code).status_code == 400


def test_code_lie_a_son_adresse(client, courriel) -> None:
    demander(client)

    assert verifier(client, courriel.dernier_code(), "autre@exemple.ci").status_code == 400


def test_nouveau_code_annule_le_precedent(client, courriel, db_session) -> None:
    demander(client)
    ancien = courriel.dernier_code()
    vieillir_les_codes(db_session, timedelta(minutes=2))
    demander(client)
    # Une chance sur un million que les deux codes soient identiques.
    if ancien != courriel.dernier_code():
        assert verifier(client, ancien).status_code == 400

    assert verifier(client, courriel.dernier_code()).status_code == 200


def test_delai_minimal_entre_deux_envois(client, courriel) -> None:
    demander(client)

    reponse = demander(client)

    assert reponse.status_code == 429
    assert 1 <= int(reponse.headers["Retry-After"]) <= 60
    assert len(courriel.messages) == 1


def test_limite_horaire(client, courriel, db_session) -> None:
    for _ in range(get_settings().otp_max_par_heure):
        assert demander(client).status_code == 202
        vieillir_les_codes(db_session, timedelta(minutes=2))

    assert demander(client).status_code == 429
    # Une heure plus tard, l'adresse peut de nouveau recevoir un code.
    vieillir_les_codes(db_session, timedelta(hours=1))
    assert demander(client).status_code == 202


def test_echec_denvoi_ne_bloque_pas_la_tentative_suivante(client, courriel, db_session) -> None:
    class CourrielEnPanne:
        def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
            raise ConnectionError("serveur SMTP injoignable")

    app.dependency_overrides[get_envoi_courriel] = CourrielEnPanne
    reponse = demander(client)
    assert (reponse.status_code, reponse.json()["code"]) == (503, "courriel_indisponible")
    assert db_session.scalar(select(CodeOtp)) is None

    app.dependency_overrides[get_envoi_courriel] = lambda: courriel
    assert demander(client).status_code == 202


def test_aucun_code_dans_les_journaux_en_production(monkeypatch, client, db_session) -> None:
    monkeypatch.setenv("ENVIRONMENT", "prod")
    monkeypatch.setenv("SMTP_HOTE", "")
    # Le vrai choix de l'expéditeur, pas la boîte en mémoire des tests.
    app.dependency_overrides.pop(get_envoi_courriel)
    get_settings.cache_clear()
    try:
        reponse = demander(client)
    finally:
        get_settings.cache_clear()

    assert (reponse.status_code, reponse.json()["code"]) == (503, "courriel_indisponible")
    assert db_session.scalar(select(CodeOtp)) is None


@pytest.mark.parametrize(
    "email",
    [
        "abc",
        "sans-arobase.exemple.ci",
        "a@b",  # pas de point dans le domaine
        "deux@@exemple.ci",
        "espace dedans@exemple.ci",
        "point..double@exemple.ci",
        "victime@exemple.ci\r\nBcc: autre@exemple.ci",  # injection d'en-tête
        "a@exemple.ci>",
        f"{'x' * 250}@exemple.ci",
        "",
    ],
)
def test_adresses_refusees(client, courriel, email) -> None:
    assert demander(client, email).status_code == 422
    assert courriel.messages == []


def test_le_message_contient_le_code_et_la_duree(client, courriel) -> None:
    demander(client)

    destinataire, texte = courriel.messages[-1]
    assert destinataire == EMAIL
    assert courriel.dernier_code() in texte
    assert f"{get_settings().otp_duree_minutes} minutes" in texte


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


def test_desactivation_coupe_lacces(client, courriel, creer_compte) -> None:
    admin = creer_compte(Role.ADMIN)
    cible = creer_compte(Role.OPERATEUR)
    url = f"/api/v1/admin/utilisateurs/{cible.utilisateur.id}"

    assert client.patch(url, json={"actif": False}, headers=admin.headers).status_code == 200
    assert client.get("/api/v1/moi", headers=cible.headers).status_code == 401
    demander(client, cible.utilisateur.email)
    reponse = verifier(client, courriel.dernier_code(), cible.utilisateur.email)
    assert reponse.status_code == 403

    # La réactivation ne ressuscite pas les anciennes sessions.
    client.patch(url, json={"actif": True}, headers=admin.headers)
    assert client.get("/api/v1/moi", headers=cible.headers).status_code == 401
