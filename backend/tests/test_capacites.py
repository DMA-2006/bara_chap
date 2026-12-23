"""Inscription unifiée, capacités client / prestataire, profil, photo et code secret."""

import uuid

import pytest

from app.core.securite import hacher_mot_de_passe
from app.modules.auth.code_secret import empreinte
from app.modules.comptes.models import Role
from app.modules.reparateurs.models import Reparateur
from tests.prix import photo

MOT_DE_PASSE = "Chantier2026"


def jeton_dinscription(client, courriel, email: str) -> str:
    client.post("/api/v1/auth/code", json={"email": email})
    corps = {"email": email, "code": courriel.dernier_code()}
    return client.post("/api/v1/auth/verifier", json=corps).json()["jeton_inscription"]


def creer_compte(http, courriel, adresse_email: str = "awa.kone@exemple.ci", **champs):
    corps = {
        "jeton_inscription": jeton_dinscription(http, courriel, adresse_email),
        "type_compte": "particulier",
        "nom": "Awa Koné",
        "telephone": "0707070707",
        "mot_de_passe": MOT_DE_PASSE,
        "code_secret": "2580",
        "client": True,
        "commune": "cocody",
        "adresse": "Riviera 2, près de la pharmacie",
        **champs,
    }
    return http.post("/api/v1/auth/creer-compte", json=corps)


def entete(reponse) -> dict:
    assert reponse.status_code == 201, reponse.text
    return {"Authorization": f"Bearer {reponse.json()['jeton']}"}


def moi(client, headers) -> dict:
    reponse = client.get("/api/v1/moi", headers=headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def nouvelle_demande(client, headers):
    corps = {
        "cle_envoi": str(uuid.uuid4()),
        "categorie": "plomberie",
        "description": "Fuite sous l'évier de la cuisine",
    }
    return client.post("/api/v1/demandes", json=corps, headers=headers)


# Inscription


def test_un_particulier_sinscrit_comme_client(client, courriel) -> None:
    headers = entete(creer_compte(client, courriel))

    compte = moi(client, headers)
    assert compte["est_client"] and not compte["est_prestataire"]
    assert compte["type_compte"] == "particulier"
    assert compte["a_code_secret"] and not compte["a_photo"]
    assert compte["utilisateur"]["role"] == "client"
    # Rien à inventer : l'« entreprise » d'un particulier, c'est lui.
    entreprise = compte["entreprise"]
    assert entreprise["nom"] == "Awa Koné"
    assert entreprise["type_client"] == "particulier"
    assert entreprise["contact_facturation"] == "Awa Koné, awa.kone@exemple.ci"
    assert entreprise["adresse"] == "Riviera 2, près de la pharmacie"
    assert compte["reparateur"] is None
    assert nouvelle_demande(client, headers).status_code == 201


def test_une_entreprise_sinscrit_comme_prestataire(client, courriel) -> None:
    reponse = creer_compte(
        client,
        courriel,
        type_compte="entreprise",
        client=False,
        prestataire=True,
        adresse=None,
        nom_entreprise="Koné Plomberie SARL",
        metiers=["plomberie"],
    )
    headers = entete(reponse)

    compte = moi(client, headers)
    assert compte["est_prestataire"] and not compte["est_client"]
    assert compte["type_compte"] == "entreprise"
    assert compte["utilisateur"]["role"] == "reparateur"
    assert compte["entreprise"] is None
    # Par défaut : la commune indiquée et le téléphone du compte.
    assert compte["reparateur"]["communes"] == ["cocody"]
    assert compte["reparateur"]["numero_paiement"] == "+2250707070707"
    assert compte["reparateur"]["statut"] == "en_attente"
    # Le dossier se complète comme une candidature.
    dossier = client.get("/api/v1/moi/inscription", headers=headers)
    assert dossier.status_code == 200
    assert "référence" in dossier.json()["manques"]
    # Pas client : il ne publie pas de besoin.
    assert nouvelle_demande(client, headers).status_code == 403


def test_un_compte_peut_etre_client_et_prestataire(client, courriel) -> None:
    reponse = creer_compte(
        client,
        courriel,
        type_compte="entreprise",
        prestataire=True,
        nom_entreprise="Boutique Awa",
        metiers=["electricite", "plomberie"],
        communes=["cocody", "yopougon"],
        numero_paiement="0505050505",
        reference_nom="Mamadou Traoré",
        reference_telephone="0101010101",
    )
    headers = entete(reponse)

    compte = moi(client, headers)
    assert compte["est_client"] and compte["est_prestataire"]
    # Le rôle garde la première capacité : client.
    assert compte["utilisateur"]["role"] == "client"
    assert compte["entreprise"]["nom"] == "Boutique Awa"
    assert compte["entreprise"]["type_client"] == "entreprise"
    assert compte["reparateur"]["numero_paiement"] == "+2250505050505"
    assert nouvelle_demande(client, headers).status_code == 201
    assert client.get("/api/v1/moi/inscription", headers=headers).status_code == 200
    assert client.get("/api/v1/moi/offres", headers=headers).status_code == 200


@pytest.mark.parametrize(
    "changements",
    [
        {"client": False},  # aucune capacité
        {"type_compte": "entreprise"},  # entreprise cliente sans nom
        {"adresse": None},  # client sans quartier ni repère
        {"client": False, "prestataire": True},  # prestataire sans métier
        {"code_secret": "12a4"},
        {"code_secret": "12345"},
        {"type_compte": "association"},
        {"role": "admin"},  # champ inconnu
        {"email": "autre@exemple.ci"},  # l'adresse vient du code vérifié
    ],
)
def test_inscription_incoherente_refusee(client, courriel, changements) -> None:
    assert creer_compte(client, courriel, **changements).status_code == 422


def test_la_reference_dun_prestataire_est_une_autre_personne(client, courriel) -> None:
    reponse = creer_compte(
        client,
        courriel,
        prestataire=True,
        metiers=["plomberie"],
        reference_nom="Moi-même",
        reference_telephone="0707070707",
    )
    assert reponse.status_code == 409
    assert reponse.json()["code"] == "reference_invalide"


def test_le_jeton_dinscription_ne_sert_quune_fois(client, courriel) -> None:
    jeton = jeton_dinscription(client, courriel, "unique@exemple.ci")
    corps = {
        "jeton_inscription": jeton,
        "type_compte": "particulier",
        "nom": "Awa Koné",
        "telephone": "0707070707",
        "mot_de_passe": MOT_DE_PASSE,
        "code_secret": "2580",
        "client": True,
        "commune": "cocody",
        "adresse": "Riviera 2",
    }
    assert client.post("/api/v1/auth/creer-compte", json=corps).status_code == 201
    reponse = client.post("/api/v1/auth/creer-compte", json=corps)
    assert reponse.status_code == 401
    assert reponse.json()["code"] == "inscription_expiree"


def test_on_se_connecte_apres_linscription(client, courriel) -> None:
    entete(creer_compte(client, courriel))
    corps = {"email": "awa.kone@exemple.ci", "mot_de_passe": MOT_DE_PASSE}
    assert client.post("/api/v1/auth/connexion", json=corps).status_code == 200


# Ajouter une capacité


def test_un_client_devient_prestataire(client, creer_compte) -> None:
    cliente = creer_compte(Role.CLIENT)
    corps = {"metiers": ["menuiserie"], "communes": ["plateau"]}

    reponse = client.post("/api/v1/moi/prestataire", json=corps, headers=cliente.headers)

    assert reponse.status_code == 201, reponse.text
    assert reponse.json()["statut"] == "en_attente"
    assert reponse.json()["numero_paiement"] == cliente.utilisateur.telephone
    compte = moi(client, cliente.headers)
    assert compte["est_client"] and compte["est_prestataire"]
    assert client.get("/api/v1/moi/inscription", headers=cliente.headers).status_code == 200
    deuxieme = client.post("/api/v1/moi/prestataire", json=corps, headers=cliente.headers)
    assert deuxieme.status_code == 409
    assert deuxieme.json()["code"] == "deja_prestataire"


def test_un_prestataire_devient_client_particulier(client, creer_reparateur_valide) -> None:
    reparateur = creer_reparateur_valide()
    corps = {"commune": "marcory", "adresse": "Zone 4, rue du Canal"}

    reponse = client.post("/api/v1/moi/client", json=corps, headers=reparateur.headers)

    assert reponse.status_code == 201, reponse.text
    assert reponse.json()["nom"] == reparateur.utilisateur.nom
    assert reponse.json()["type_client"] == "particulier"
    compte = moi(client, reparateur.headers)
    assert compte["est_client"] and compte["est_prestataire"]
    assert compte["type_compte"] == "particulier"
    deuxieme = client.post("/api/v1/moi/client", json=corps, headers=reparateur.headers)
    assert deuxieme.json()["code"] == "deja_client"


def test_devenir_client_entreprise_exige_son_nom(client, creer_compte) -> None:
    reparateur = creer_compte(Role.REPARATEUR)
    corps = {"type_client": "entreprise", "commune": "plateau", "adresse": "Avenue Chardy"}

    reponse = client.post("/api/v1/moi/client", json=corps, headers=reparateur.headers)
    assert reponse.status_code == 422
    assert reponse.json()["code"] == "nom_entreprise_requis"

    corps["nom_entreprise"] = "Chardy Services"
    reponse = client.post("/api/v1/moi/client", json=corps, headers=reparateur.headers)
    assert reponse.status_code == 201
    assert reponse.json()["nom"] == "Chardy Services"


def test_le_personnel_na_pas_de_capacite(client, creer_compte) -> None:
    operateur = creer_compte(Role.OPERATEUR)
    corps = {"commune": "marcory", "adresse": "Zone 4"}

    reponse = client.post("/api/v1/moi/client", json=corps, headers=operateur.headers)
    assert reponse.status_code == 403
    compte = moi(client, operateur.headers)
    assert not compte["est_client"] and not compte["est_prestataire"]


def test_un_compte_double_agit_en_client_sur_ses_demandes(
    client, creer_reparateur_valide, creer_compte
) -> None:
    """Un prestataire devenu client voit ses demandes comme un client, sans les autres."""
    reparateur = creer_reparateur_valide()
    autre = creer_compte(Role.CLIENT)
    autre_demande = nouvelle_demande(client, autre.headers).json()["id"]
    corps = {"commune": "marcory", "adresse": "Zone 4"}
    assert client.post("/api/v1/moi/client", json=corps, headers=reparateur.headers).is_success

    demande = nouvelle_demande(client, reparateur.headers)
    assert demande.status_code == 201, demande.text
    base = f"/api/v1/demandes/{demande.json()['id']}"

    liste = client.get("/api/v1/demandes", headers=reparateur.headers).json()
    assert [d["id"] for d in liste] == [demande.json()["id"]]
    # Vue client : pas les champs du personnel.
    assert "operateur_id" not in liste[0]
    message = {"cle_envoi": str(uuid.uuid4()), "contenu": "Bonjour"}
    envoye = client.post(f"{base}/messages", json=message, headers=reparateur.headers)
    assert envoye.status_code == 201, envoye.text
    assert envoye.json()["emetteur"] == "client"
    assert client.get(f"{base}/messages", headers=reparateur.headers).status_code == 200
    # Une demande d'un autre client reste introuvable.
    reponse = client.get(f"/api/v1/demandes/{autre_demande}", headers=reparateur.headers)
    assert reponse.status_code == 404
    reponse = client.get(f"/api/v1/demandes/{autre_demande}/messages", headers=reparateur.headers)
    assert reponse.status_code == 404


# Profil et photo


def test_modifier_son_nom_et_son_telephone(client, creer_compte) -> None:
    cliente = creer_compte(Role.CLIENT)
    corps = {"nom": "Awa Diallo", "telephone": "01 02 03 04 05"}

    reponse = client.patch("/api/v1/moi", json=corps, headers=cliente.headers)

    assert reponse.status_code == 200
    assert reponse.json()["nom"] == "Awa Diallo"
    assert reponse.json()["telephone"] == "+2250102030405"
    refus = client.patch("/api/v1/moi", json={"role": "admin"}, headers=cliente.headers)
    assert refus.status_code == 422


def envoyer_photo(client, compte, contenu: bytes | None = None):
    fichier = {"fichier": ("moi.jpg", contenu or photo(), "image/jpeg")}
    return client.put("/api/v1/moi/photo", files=fichier, headers=compte.headers)


def test_photo_de_profil(client, creer_compte) -> None:
    cliente = creer_compte(Role.CLIENT)
    voisin = creer_compte(Role.REPARATEUR)
    url = f"/api/v1/utilisateurs/{cliente.utilisateur.id}/photo"
    assert client.get(url, headers=voisin.headers).status_code == 404

    assert envoyer_photo(client, cliente).status_code == 200

    compte = moi(client, cliente.headers)
    assert compte["a_photo"]
    assert compte["photo_url"] == url
    lue = client.get(url, headers=voisin.headers)
    assert lue.status_code == 200
    assert lue.headers["content-type"] == "image/jpeg"
    assert lue.content.startswith(b"\xff\xd8")
    assert client.get(url).status_code == 401


def test_la_photo_doit_etre_une_image(client, creer_compte) -> None:
    cliente = creer_compte(Role.CLIENT)
    assert envoyer_photo(client, cliente, b"pas une image").status_code == 415


def test_la_photo_dun_candidat_sert_aussi_de_photo_du_visage(
    client, creer_compte, stockage
) -> None:
    candidat = creer_compte(Role.REPARATEUR)

    assert envoyer_photo(client, candidat).status_code == 200
    assert envoyer_photo(client, candidat).status_code == 200

    dossier = client.get("/api/v1/moi/inscription", headers=candidat.headers).json()
    assert dossier["a_une_photo"]
    # Les anciennes versions sont effacées : une photo de profil, une photo du visage.
    fichiers = [f for f in stockage.racine.rglob("*") if f.is_file()]
    assert len(fichiers) == 2


def test_la_photo_verifiee_dun_reparateur_valide_ne_change_pas(
    client, creer_reparateur_valide, db_session
) -> None:
    reparateur = creer_reparateur_valide()
    fiche = db_session.get(Reparateur, reparateur.utilisateur.id)
    fiche.photo_cle = "reparateurs/verifiee.jpg"
    db_session.commit()

    assert envoyer_photo(client, reparateur).status_code == 200

    db_session.refresh(fiche)
    assert fiche.photo_cle == "reparateurs/verifiee.jpg"


# Code secret


def definir_code(client, compte, code="2580", mot_de_passe=MOT_DE_PASSE):
    corps = {"mot_de_passe": mot_de_passe, "code_secret": code}
    return client.put("/api/v1/moi/code-secret", json=corps, headers=compte.headers)


@pytest.fixture
def avec_mot_de_passe(db_session):
    def appliquer(compte):
        compte.utilisateur.mot_de_passe = hacher_mot_de_passe(MOT_DE_PASSE)
        db_session.commit()
        return compte

    return appliquer


def test_definir_son_code_secret_avec_son_mot_de_passe(
    client, creer_compte, avec_mot_de_passe
) -> None:
    cliente = avec_mot_de_passe(creer_compte(Role.CLIENT))
    assert not moi(client, cliente.headers)["a_code_secret"]

    refus = definir_code(client, cliente, mot_de_passe="Mauvais2026")
    assert refus.status_code == 403
    assert refus.json()["code"] == "mot_de_passe_incorrect"
    assert definir_code(client, cliente, code="12").status_code == 422

    assert definir_code(client, cliente).status_code == 204
    assert moi(client, cliente.headers)["a_code_secret"]


def changer_numero(client, compte, code: str | None = None):
    corps = {"numero_paiement": "0101010101"}
    if code is not None:
        corps["code_secret"] = code
    return client.put("/api/v1/moi/numero-paiement", json=corps, headers=compte.headers)


def test_sans_code_secret_rien_nest_exige(client, creer_reparateur_valide) -> None:
    reparateur = creer_reparateur_valide()

    reponse = changer_numero(client, reparateur)

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["numero_paiement"] == "+2250101010101"


def test_choisir_lapplication_qui_recoit_les_gains(client, creer_reparateur_valide) -> None:
    reparateur = creer_reparateur_valide()
    corps = {"numero_paiement": "0101010101", "moyen_paiement": "wave"}

    reponse = client.put("/api/v1/moi/numero-paiement", json=corps, headers=reparateur.headers)

    assert reponse.status_code == 200, reponse.text
    assert reponse.json()["moyen_paiement"] == "wave"
    refus = client.put(
        "/api/v1/moi/numero-paiement",
        json={**corps, "moyen_paiement": "especes"},
        headers=reparateur.headers,
    )
    assert refus.status_code == 422


def test_changer_le_numero_mobile_money_exige_le_code(
    client, creer_reparateur_valide, db_session
) -> None:
    reparateur = creer_reparateur_valide()
    reparateur.utilisateur.code_secret = empreinte("2580")
    db_session.commit()

    sans_code = changer_numero(client, reparateur)
    assert sans_code.status_code == 403
    assert sans_code.json()["code"] == "code_secret_requis"
    faux = changer_numero(client, reparateur, "1111")
    assert faux.status_code == 403
    assert faux.json()["code"] == "code_secret_invalide"
    assert "encore 4 essais" in faux.json()["detail"]

    bon = changer_numero(client, reparateur, "2580")
    assert bon.status_code == 200
    assert bon.json()["numero_paiement"] == "+2250101010101"


def test_cinq_erreurs_bloquent_le_code_15_minutes(
    client, creer_reparateur_valide, db_session
) -> None:
    reparateur = creer_reparateur_valide()
    reparateur.utilisateur.code_secret = empreinte("2580")
    db_session.commit()

    for _ in range(4):
        assert changer_numero(client, reparateur, "0000").status_code == 403
    bloque = changer_numero(client, reparateur, "0000")
    assert bloque.status_code == 429
    assert bloque.json()["code"] == "code_secret_bloque"
    assert "15 min" in bloque.json()["detail"]
    assert int(bloque.headers["Retry-After"]) > 14 * 60
    # Même le bon code attend la fin du blocage.
    assert changer_numero(client, reparateur, "2580").status_code == 429


def test_le_numero_du_dossier_aussi_exige_le_code(client, creer_compte, db_session) -> None:
    candidat = creer_compte(Role.REPARATEUR)
    candidat.utilisateur.code_secret = empreinte("2580")
    db_session.commit()
    url = "/api/v1/moi/inscription"

    reponse = client.patch(url, json={"numero_paiement": "0101010101"}, headers=candidat.headers)
    assert reponse.status_code == 403
    # Les autres champs ne demandent rien.
    reponse = client.patch(url, json={"communes": ["plateau"]}, headers=candidat.headers)
    assert reponse.status_code == 200
    corps = {"numero_paiement": "0101010101", "code_secret": "2580"}
    reponse = client.patch(url, json=corps, headers=candidat.headers)
    assert reponse.status_code == 200
    assert reponse.json()["numero_paiement"] == "+2250101010101"


def test_accepter_un_devis_exige_le_code(dossier_prix, db_session) -> None:
    d = dossier_prix
    devis = d.avec_devis()
    d.cliente.utilisateur.code_secret = empreinte("2580")
    db_session.commit()
    url = f"{d.base}/devis/{devis['id']}/accepter"

    sans_code = d.http.post(url, headers=d.cliente.headers)
    assert sans_code.status_code == 403
    assert sans_code.json()["code"] == "code_secret_requis"
    faux = d.http.post(url, json={"code_secret": "9999"}, headers=d.cliente.headers)
    assert faux.json()["code"] == "code_secret_invalide"
    assert d.devis()[0]["statut"] == "envoye"

    bon = d.http.post(url, json={"code_secret": "2580"}, headers=d.cliente.headers)
    assert bon.status_code == 200, bon.text
    assert bon.json()["statut"] == "accepte"
