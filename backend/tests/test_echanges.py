"""Le client et chaque réparateur ne voient que leur propre fil (RG7)."""

import uuid

import pytest
from sqlalchemy.exc import IntegrityError

from app.modules.comptes.models import Role
from app.modules.echanges.models import Canal, Message, TypeMessage


class Dossier:
    """Une demande avec un échange client et un fil pour chacun des deux réparateurs."""

    def __init__(self, client, creer_compte, creer_reparateur_valide, creer_demande) -> None:
        self.http = client
        self.cliente = creer_compte(Role.CLIENT)
        self.operateur = creer_compte(Role.OPERATEUR)
        self.premier = creer_reparateur_valide()
        self.second = creer_reparateur_valide()
        self.id = creer_demande(self.cliente)["id"]
        self.url = f"/api/v1/demandes/{self.id}/messages"

    def envoyer(self, compte, contenu: str, **champs):
        corps = {"cle_envoi": str(uuid.uuid4()), "contenu": contenu, **champs}
        return self.http.post(self.url, json=corps, headers=compte.headers)

    def vers(self, reparateur, contenu: str):
        return self.envoyer(
            self.operateur,
            contenu,
            canal="reparateur",
            reparateur_id=str(reparateur.utilisateur.id),
        )

    def lire(self, compte, **filtres):
        return self.http.get(self.url, params=filtres, headers=compte.headers)

    def textes(self, compte, **filtres) -> list[str]:
        reponse = self.lire(compte, **filtres)
        assert reponse.status_code == 200, reponse.text
        return [m["contenu"] for m in reponse.json()]


@pytest.fixture
def dossier(client, creer_compte, creer_reparateur_valide, creer_demande) -> Dossier:
    return Dossier(client, creer_compte, creer_reparateur_valide, creer_demande)


@pytest.fixture
def echanges(dossier: Dossier) -> Dossier:
    dossier.envoyer(dossier.cliente, "Adresse : rue des Jardins")
    dossier.envoyer(dossier.operateur, "Bien reçu")
    dossier.vers(dossier.premier, "Votre prix ?")
    dossier.envoyer(dossier.premier, "30 000 F")
    dossier.vers(dossier.second, "Disponible ?")
    return dossier


def test_chacun_ne_voit_que_son_fil(echanges: Dossier) -> None:
    d = echanges

    assert d.textes(d.cliente) == ["Adresse : rue des Jardins", "Bien reçu"]
    assert d.textes(d.premier) == ["Votre prix ?", "30 000 F"]
    assert d.textes(d.second) == ["Disponible ?"]


def test_le_personnel_choisit_le_fil(echanges: Dossier) -> None:
    d = echanges

    assert d.textes(d.operateur) == ["Adresse : rue des Jardins", "Bien reçu"]
    assert d.textes(
        d.operateur, canal="reparateur", reparateur_id=str(d.second.utilisateur.id)
    ) == ["Disponible ?"]


def test_emetteurs_sans_nom_de_personne(echanges: Dossier) -> None:
    d = echanges
    messages = d.lire(d.cliente).json()

    assert [(m["emetteur"], m["de_moi"]) for m in messages] == [
        ("client", True),
        ("barachap", False),
    ]
    assert "auteur_id" not in messages[0]


@pytest.mark.parametrize("cible", ["canal", "autre réparateur"])
def test_un_reparateur_ne_sort_pas_de_son_fil(echanges: Dossier, cible) -> None:
    d = echanges
    filtres = (
        {"canal": "client"} if cible == "canal" else {"reparateur_id": str(d.second.utilisateur.id)}
    )

    assert d.lire(d.premier, **filtres).status_code == 403
    assert d.envoyer(d.premier, "intrusion", **filtres).status_code == 403


@pytest.mark.parametrize("cible", ["canal", "réparateur"])
def test_le_client_ne_sort_pas_de_son_fil(echanges: Dossier, cible) -> None:
    d = echanges
    filtres = (
        {"canal": "reparateur"}
        if cible == "canal"
        else {"reparateur_id": str(d.premier.utilisateur.id)}
    )

    assert d.lire(d.cliente, **filtres).status_code == 403
    assert d.envoyer(d.cliente, "intrusion", **filtres).status_code == 403


def test_un_autre_client_ne_voit_rien(echanges: Dossier, creer_compte) -> None:
    intrus = creer_compte(Role.CLIENT)

    assert echanges.lire(intrus).status_code == 404
    assert echanges.envoyer(intrus, "bonjour").status_code == 404


def test_un_reparateur_non_consulte_ne_voit_rien(
    echanges: Dossier, creer_reparateur_valide
) -> None:
    intrus = creer_reparateur_valide()

    assert echanges.lire(intrus).status_code == 404
    # Il ne peut pas ouvrir un fil de lui-même.
    assert echanges.envoyer(intrus, "je suis disponible").status_code == 404


def test_pas_de_fil_avec_un_reparateur_non_valide(dossier: Dossier, creer_compte) -> None:
    en_attente = creer_compte(Role.REPARATEUR)

    reponse = dossier.vers(en_attente, "Votre prix ?")

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "reparateur_non_valide"


def test_un_reparateur_suspendu_perd_lacces(echanges: Dossier, creer_compte) -> None:
    d = echanges
    admin = creer_compte(Role.ADMIN)
    d.http.post(
        f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}/suspendre", headers=admin.headers
    )

    assert d.lire(d.premier).status_code == 404
    assert d.http.get("/api/v1/moi/fils", headers=d.premier.headers).json() == []
    assert d.vers(d.premier, "encore là ?").status_code == 409


@pytest.mark.parametrize(
    "champs",
    [{"canal": "reparateur"}, {"reparateur_id": str(uuid.uuid4())}],
    ids=["sans reparateur", "sans canal"],
)
def test_fil_incoherent(dossier: Dossier, champs) -> None:
    assert dossier.envoyer(dossier.operateur, "?", **champs).status_code == 422


def test_la_base_refuse_un_message_sans_destinataire(dossier: Dossier, db_session) -> None:
    db_session.add(
        Message(
            demande_id=uuid.UUID(dossier.id),
            auteur_id=dossier.operateur.utilisateur.id,
            canal=Canal.REPARATEUR,
            type=TypeMessage.TEXTE,
            contenu="visible par tous les réparateurs ?",
            cle_envoi=uuid.uuid4(),
        )
    )

    with pytest.raises(IntegrityError, match="ck_message_canal_coherent"):
        db_session.commit()


def test_ne_relire_que_les_nouveaux_messages(echanges: Dossier) -> None:
    d = echanges
    premier = d.lire(d.cliente, limite=1).json()

    assert [m["contenu"] for m in premier] == ["Adresse : rue des Jardins"]
    assert d.textes(d.cliente, apres=premier[-1]["numero"]) == ["Bien reçu"]


def test_message_renvoye_sans_doublon(dossier: Dossier) -> None:
    cle = str(uuid.uuid4())

    premier = dossier.envoyer(dossier.cliente, "Bonjour", cle_envoi=cle)
    second = dossier.envoyer(dossier.cliente, "Bonjour", cle_envoi=cle)

    assert (premier.status_code, second.status_code) == (201, 200)
    assert second.json() == premier.json()
    assert dossier.textes(dossier.cliente) == ["Bonjour"]


def test_cle_reutilisee_vers_un_autre_fil(dossier: Dossier) -> None:
    cle = str(uuid.uuid4())
    dossier.envoyer(dossier.operateur, "au client", cle_envoi=cle)

    reponse = dossier.envoyer(
        dossier.operateur,
        "au réparateur",
        cle_envoi=cle,
        canal="reparateur",
        reparateur_id=str(dossier.premier.utilisateur.id),
    )

    assert reponse.status_code == 409


def test_liste_des_fils_dun_reparateur(echanges: Dossier) -> None:
    d = echanges

    fils = d.http.get("/api/v1/moi/fils", headers=d.premier.headers).json()

    assert [f["demande_id"] for f in fils] == [d.id]
    # Rien qui identifie le client ou localise la panne au-delà de la commune.
    assert set(fils[0]) == {
        "demande_id",
        "reference",
        "categorie",
        "commune",
        "statut",
        "dernier_numero",
    }
    assert d.http.get(f"/api/v1/demandes/{d.id}", headers=d.premier.headers).status_code == 403
