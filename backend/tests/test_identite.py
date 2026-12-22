"""Gestion des identités : pas d'énumération des comptes, sessions fermées quand il le faut."""

from datetime import timedelta

from sqlalchemy import func, select, update

from app.core.horloge import maintenant
from app.modules.auth import service
from app.modules.auth.models import InscriptionGoogle, SessionUtilisateur, TentativeConnexion
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes.models import Role
from tests.test_mot_de_passe import connecter, inscrire

INCONNUE = "personne@exemple.ci"


def test_une_adresse_sans_compte_se_bloque_comme_un_compte(client, courriel) -> None:
    inscrire(client, courriel)
    for _ in range(5):
        assert connecter(client, mot_de_passe="Mauvais2026").status_code == 401
        assert connecter(client, mot_de_passe="Mauvais2026", email=INCONNUE).status_code == 401

    existant = connecter(client, mot_de_passe="Mauvais2026")
    inconnu = connecter(client, mot_de_passe="Mauvais2026", email=INCONNUE)
    # Le blocage ne trahit pas l'existence du compte.
    assert existant.status_code == inconnu.status_code == 429
    assert existant.json() == inconnu.json()
    assert inconnu.json()["code"] == "compte_bloque"


def test_le_blocage_dune_adresse_inconnue_expire(client, db_session) -> None:
    for _ in range(5):
        connecter(client, mot_de_passe="Mauvais2026", email=INCONNUE)
    db_session.execute(
        update(TentativeConnexion).values(bloque_jusqu_au=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()
    assert connecter(client, mot_de_passe="Mauvais2026", email=INCONNUE).status_code == 401


def test_deconnexion_partout_ferme_toutes_les_sessions(client, creer_compte, db_session) -> None:
    compte = creer_compte(Role.CLIENT)
    autre_appareil = {
        "Authorization": f"Bearer {ouvrir_session(db_session, compte.utilisateur.id)}"
    }
    db_session.commit()
    assert client.get("/api/v1/moi", headers=autre_appareil).status_code == 200

    reponse = client.post("/api/v1/auth/deconnexion-partout", headers=compte.headers)
    assert reponse.status_code == 204
    assert client.get("/api/v1/moi", headers=autre_appareil).status_code == 401
    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401
    ouvertes = db_session.scalar(
        select(func.count()).where(SessionUtilisateur.revoquee_le.is_(None))
    )
    assert ouvertes == 0


def test_une_session_expiree_ne_sert_plus(client, creer_compte, db_session) -> None:
    compte = creer_compte(Role.CLIENT)
    db_session.execute(
        update(SessionUtilisateur).values(expire_le=maintenant() - timedelta(seconds=1))
    )
    db_session.commit()
    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401


def test_purge_des_compteurs_et_inscriptions_perimes(db_session) -> None:
    ancien = maintenant() - timedelta(days=3)
    db_session.add_all(
        [
            TentativeConnexion(email="vieux@exemple.ci", echecs_connexion=2, maj_le=ancien),
            TentativeConnexion(email="recent@exemple.ci", echecs_connexion=2),
            # Encore bloquée : gardée même si ancienne.
            TentativeConnexion(
                email="bloque@exemple.ci",
                maj_le=ancien,
                bloque_jusqu_au=maintenant() + timedelta(minutes=5),
            ),
            InscriptionGoogle(email="a@gmail.com", sub="1", empreinte="x" * 64, expire_le=ancien),
        ]
    )
    db_session.commit()

    service.purger(db_session)

    restants = set(db_session.scalars(select(TentativeConnexion.email)))
    assert restants == {"recent@exemple.ci", "bloque@exemple.ci"}
    assert db_session.scalar(select(InscriptionGoogle)) is None
