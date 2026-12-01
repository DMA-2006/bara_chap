import re
import uuid

import pytest
from sqlalchemy import func, select, update

from app.modules.comptes.models import Role
from app.modules.demandes.models import Demande, Statut


@pytest.fixture
def cliente(creer_compte):
    return creer_compte(Role.CLIENT)


@pytest.fixture
def operateur(creer_compte):
    return creer_compte(Role.OPERATEUR)


def forcer_statut(db, demande: dict, statut: Statut) -> None:
    """Place une demande dans un statut que le lot 2 ne sait pas encore atteindre."""
    db.execute(update(Demande).where(Demande.id == uuid.UUID(demande["id"])).values(statut=statut))
    db.commit()


def test_nouvelle_demande(cliente, creer_demande) -> None:
    demande = creer_demande(cliente, urgence="urgente")

    assert demande["statut"] == "NOUVELLE"
    assert re.fullmatch(r"BC-\d{4}-\d{6}", demande["reference"])
    assert demande["commune"] == "cocody"  # celle de l'entreprise


def test_commune_choisie(cliente, creer_demande) -> None:
    assert creer_demande(cliente, commune="marcory")["commune"] == "marcory"


def test_references_differentes(cliente, creer_demande) -> None:
    assert creer_demande(cliente)["reference"] != creer_demande(cliente)["reference"]


def test_renvoi_apres_coupure_sans_doublon(client, cliente, creer_demande, db_session) -> None:
    cle = str(uuid.uuid4())
    premiere = creer_demande(cliente, cle_envoi=cle)

    corps = {"cle_envoi": cle, "categorie": "climatisation", "description": "Renvoi"}
    reponse = client.post("/api/v1/demandes", json=corps, headers=cliente.headers)

    assert reponse.status_code == 200
    assert reponse.json() == premiere
    assert db_session.scalar(select(func.count()).select_from(Demande)) == 1


def test_la_meme_cle_chez_deux_clients(creer_compte, creer_demande) -> None:
    cle = str(uuid.uuid4())
    premier = creer_demande(creer_compte(Role.CLIENT), cle_envoi=cle)
    second = creer_demande(creer_compte(Role.CLIENT), cle_envoi=cle)

    assert premier["id"] != second["id"]


@pytest.mark.parametrize(
    "changement",
    [
        {"statut": "VALIDEE"},
        {"entreprise_id": str(uuid.uuid4())},
        {"description": "  "},
        {"categorie": "maconnerie"},
        {"commune": "bouake"},
        {"cle_envoi": "abc"},
    ],
)
def test_saisies_refusees(client, cliente, changement) -> None:
    corps = {
        "cle_envoi": str(uuid.uuid4()),
        "categorie": "plomberie",
        "description": "Fuite",
        **changement,
    }

    assert client.post("/api/v1/demandes", json=corps, headers=cliente.headers).status_code == 422


def test_chaque_client_ne_voit_que_ses_demandes(client, creer_compte, creer_demande) -> None:
    premier, second = creer_compte(Role.CLIENT), creer_compte(Role.CLIENT)
    demande = creer_demande(premier)
    url = f"/api/v1/demandes/{demande['id']}"

    assert client.get("/api/v1/demandes", headers=second.headers).json() == []
    assert client.get(url, headers=second.headers).status_code == 404
    assert client.post(f"{url}/annuler", headers=second.headers).status_code == 404
    assert client.get(url, headers=premier.headers).status_code == 200


def test_le_client_ne_voit_pas_les_champs_internes(
    client, cliente, operateur, creer_demande
) -> None:
    url = f"/api/v1/demandes/{creer_demande(cliente)['id']}"
    client.post(f"{url}/prendre-en-charge", headers=operateur.headers)
    internes = {"operateur_id", "cree_par", "entreprise_id", "latitude", "longitude"}

    vue_client = client.get(url, headers=cliente.headers).json()
    liste_client = client.get("/api/v1/demandes", headers=cliente.headers).json()
    vue_interne = client.get(url, headers=operateur.headers).json()

    assert not internes & vue_client.keys()
    assert not internes & liste_client[0].keys()
    assert internes <= vue_interne.keys()
    assert vue_interne["entreprise_nom"].startswith("Boutique")


def test_prise_en_charge_une_seule_fois(
    client, cliente, creer_compte, creer_demande, operateur
) -> None:
    url = f"/api/v1/demandes/{creer_demande(cliente)['id']}"

    reponse = client.post(f"{url}/prendre-en-charge", headers=operateur.headers)
    assert reponse.json()["statut"] == "EN_QUALIFICATION"
    assert reponse.json()["operateur_id"] == str(operateur.utilisateur.id)

    autre = creer_compte(Role.OPERATEUR)
    reponse = client.post(f"{url}/prendre-en-charge", headers=autre.headers)
    assert reponse.status_code == 409
    assert reponse.json()["code"] == "transition_interdite"
    assert client.get(url, headers=autre.headers).json()["operateur_id"] == str(
        operateur.utilisateur.id
    )


def test_prise_en_charge_refusee_depuis_devis_refuse(
    client, cliente, creer_demande, operateur, db_session
) -> None:
    demande = creer_demande(cliente)
    forcer_statut(db_session, demande, Statut.DEVIS_REFUSE)

    url = f"/api/v1/demandes/{demande['id']}/prendre-en-charge"

    assert client.post(url, headers=operateur.headers).status_code == 409


def test_annulation_et_journal(client, cliente, creer_demande, operateur) -> None:
    url = f"/api/v1/demandes/{creer_demande(cliente)['id']}"

    reponse = client.post(
        f"{url}/annuler", json={"motif": "Panne résolue"}, headers=cliente.headers
    )
    assert reponse.json()["statut"] == "ANNULEE"
    assert client.post(f"{url}/annuler", headers=cliente.headers).status_code == 409
    assert client.post(f"{url}/prendre-en-charge", headers=operateur.headers).status_code == 409

    journal = client.get(f"{url}/journal", headers=operateur.headers).json()
    assert [(ligne["nouveau_statut"], ligne["motif"]) for ligne in journal] == [
        ("NOUVELLE", None),
        ("ANNULEE", "Panne résolue"),
    ]
    assert journal[1]["auteur_id"] == str(cliente.utilisateur.id)


@pytest.mark.parametrize(
    "statut",
    [
        Statut.EN_COURS,
        Statut.PREUVES_ENVOYEES,
        Statut.VALIDEE,
        Statut.FACTUREE,
        Statut.CLOTUREE,
        Statut.EN_LITIGE,
        Statut.ANNULEE,
    ],
)
def test_pas_dannulation_directe_apres_le_debut_des_travaux(
    client, cliente, creer_compte, creer_demande, db_session, statut
) -> None:
    demande = creer_demande(cliente)
    forcer_statut(db_session, demande, statut)
    url = f"/api/v1/demandes/{demande['id']}/annuler"

    # Même l'administrateur : un litige s'arbitre par sa propre action (T19).
    for compte in (cliente, creer_compte(Role.ADMIN)):
        assert client.post(url, headers=compte.headers).status_code == 409


def test_file_des_demandes(client, cliente, creer_demande, operateur) -> None:
    premiere, seconde = creer_demande(cliente), creer_demande(cliente)
    client.post(f"/api/v1/demandes/{premiere['id']}/prendre-en-charge", headers=operateur.headers)

    def ids(**filtres) -> list[str]:
        reponse = client.get("/api/v1/demandes", params=filtres, headers=operateur.headers)
        return [d["id"] for d in reponse.json()]

    assert ids() == [seconde["id"], premiere["id"]]
    assert ids(statut="NOUVELLE") == [seconde["id"]]
    assert ids(les_miennes=True) == [premiere["id"]]
