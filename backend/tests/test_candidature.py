"""Le réparateur s'inscrit lui-même ; l'administrateur examine, valide ou refuse."""

import uuid

import pytest
from sqlalchemy import select

from app.modules.comptes.models import Role
from app.modules.reparateurs.models import PreuveMetier, Reparateur
from tests.prix import photo

EMAIL = "ibrahim.traore@exemple.ci"
NUMERO = "0505050505"
FICHE = {
    "nom": "Ibrahim Traoré",
    "telephone": NUMERO,
    "mot_de_passe": "Chantier2026",
    "metiers": ["plomberie", "electricite"],
    "communes": ["cocody"],
    "numero_paiement": NUMERO,
    "reference_nom": "Mamadou Koné",
    "reference_telephone": "0707070707",
}


class Candidat:
    def __init__(self, http, headers: dict, identifiant: str) -> None:
        self.http = http
        self.headers = headers
        self.id = identifiant

    def dossier(self) -> dict:
        reponse = self.http.get("/api/v1/moi/inscription", headers=self.headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def document(self, nom: str, contenu: bytes | None = None):
        return self.http.put(
            f"/api/v1/moi/inscription/{nom}",
            files={"fichier": ("doc.jpg", contenu or photo(), "image/jpeg")},
            headers=self.headers,
        )

    def preuve(self, cle: str | None = None, type_: str = "diplome"):
        return self.http.post(
            "/api/v1/moi/inscription/preuves",
            data={"cle_envoi": cle or str(uuid.uuid4()), "type": type_},
            files={"fichier": ("diplome.jpg", photo(), "image/jpeg")},
            headers=self.headers,
        )

    def retirer(self, preuve_id: str):
        url = f"/api/v1/moi/inscription/preuves/{preuve_id}/retirer"
        return self.http.post(url, headers=self.headers)

    def envoyer(self):
        return self.http.post("/api/v1/moi/inscription/envoyer", headers=self.headers)

    def modifier(self, **champs):
        return self.http.patch("/api/v1/moi/inscription", json=champs, headers=self.headers)

    def complet(self) -> None:
        assert self.document("photo").status_code == 200
        assert self.document("piece-identite").status_code == 200
        assert self.preuve().status_code == 201


def jeton_dinscription(client, courriel, email: str = EMAIL) -> str:
    client.post("/api/v1/auth/code", json={"email": email})
    corps = {"email": email, "code": courriel.dernier_code()}
    return client.post("/api/v1/auth/verifier", json=corps).json()["jeton_inscription"]


def inscrire(client, jeton: str, **champs):
    corps = {**FICHE, "jeton_inscription": jeton, **champs}
    return client.post("/api/v1/auth/inscription-reparateur", json=corps)


@pytest.fixture
def candidat(client, courriel) -> Candidat:
    reponse = inscrire(client, jeton_dinscription(client, courriel))
    assert reponse.status_code == 201, reponse.text
    headers = {"Authorization": f"Bearer {reponse.json()['jeton']}"}
    return Candidat(client, headers, reponse.json()["utilisateur"]["id"])


@pytest.fixture
def admin(creer_compte):
    return creer_compte(Role.ADMIN)


class Examen:
    def __init__(self, http, admin, candidat: Candidat) -> None:
        self.http = http
        self.headers = admin.headers
        self.base = f"/api/v1/admin/reparateurs/{candidat.id}"

    def dossier(self) -> dict:
        return self.http.get(f"{self.base}/dossier", headers=self.headers).json()

    def verifier_les_papiers(self) -> None:
        dates = {"contrat_signe_le": "2026-11-01", "identite_verifiee_le": "2026-11-02"}
        assert self.http.patch(self.base, json=dates, headers=self.headers).status_code == 200

    def valider(self):
        return self.http.post(f"{self.base}/valider", headers=self.headers)

    def refuser(self, motif: str = "Pièce d'identité illisible"):
        return self.http.post(f"{self.base}/refuser", json={"motif": motif}, headers=self.headers)


@pytest.fixture
def examen(client, admin, candidat) -> Examen:
    return Examen(client, admin, candidat)


# S'inscrire


def test_le_candidat_sinscrit_et_voit_ce_qui_manque(candidat: Candidat) -> None:
    dossier = candidat.dossier()

    assert dossier["statut"] == "en_attente"
    assert dossier["metiers"] == ["plomberie", "electricite"]
    assert dossier["reference_telephone"] == "+2250707070707"
    assert dossier["manques"] == ["photo du visage", "pièce d'identité", "preuve du métier"]


def test_ladresse_vient_du_code_verifie(client, courriel) -> None:
    jeton = jeton_dinscription(client, courriel)

    assert inscrire(client, jeton, email="autre@exemple.ci").status_code == 422
    assert inscrire(client, "faux").json()["code"] == "inscription_expiree"
    utilisateur = inscrire(client, jeton).json()["utilisateur"]
    assert (utilisateur["email"], utilisateur["telephone"]) == (EMAIL, "+2250505050505")
    # Le jeton d'inscription ne sert qu'une fois.
    assert inscrire(client, jeton).status_code == 401


@pytest.mark.parametrize(
    "ajout",
    [
        {"statut": "valide"},
        {"contrat_signe_le": "2026-11-01"},
        {"identite_verifiee_le": "2026-11-01"},
        {"score_interne": 100},
        {"role": "admin"},
        {"metiers": []},
        {"metiers": ["maconnerie"]},
    ],
)
def test_le_candidat_ne_remplit_pas_les_champs_reserves(client, courriel, ajout: dict) -> None:
    assert inscrire(client, jeton_dinscription(client, courriel), **ajout).status_code == 422


def test_la_reference_est_une_autre_personne(client, courriel, candidat: Candidat) -> None:
    assert candidat.modifier(reference_telephone=NUMERO).json()["code"] == "reference_invalide"

    jeton = jeton_dinscription(client, courriel, "autre.candidat@exemple.ci")
    reponse = inscrire(client, jeton, telephone="0101010101", reference_telephone="0101010101")
    assert reponse.json()["code"] == "reference_invalide"


def test_le_telephone_est_obligatoire(client, courriel) -> None:
    corps = {**FICHE, "jeton_inscription": jeton_dinscription(client, courriel)}
    del corps["telephone"]

    assert client.post("/api/v1/auth/inscription-reparateur", json=corps).status_code == 422


def test_la_reference_est_obligatoire(client, courriel) -> None:
    corps = {**FICHE, "jeton_inscription": jeton_dinscription(client, courriel)}
    del corps["reference_nom"]

    assert client.post("/api/v1/auth/inscription-reparateur", json=corps).status_code == 422


# Constituer et envoyer le dossier


def test_un_dossier_incomplet_ne_part_pas(candidat: Candidat) -> None:
    candidat.document("photo")

    reponse = candidat.envoyer()

    assert reponse.json()["code"] == "dossier_incomplet"
    assert "pièce d'identité, preuve du métier" in reponse.json()["detail"]


def test_un_dossier_complet_part_a_lexamen(candidat: Candidat) -> None:
    candidat.complet()

    assert candidat.envoyer().json()["statut"] == "a_examiner"
    assert candidat.envoyer().status_code == 200  # renvoi


def test_le_dossier_envoye_ne_bouge_plus(candidat: Candidat) -> None:
    candidat.complet()
    candidat.envoyer()
    preuve = candidat.dossier()["preuves"][0]["id"]

    refus = [
        candidat.modifier(metiers=["climatisation"]),
        candidat.document("photo"),
        candidat.document("piece-identite"),
        candidat.preuve(),
        candidat.retirer(preuve),
    ]

    assert [r.json()["code"] for r in refus] == ["dossier_en_examen"] * 5


def test_un_envoi_de_preuve_repete_ne_fait_pas_de_doublon(candidat: Candidat, db_session) -> None:
    cle = str(uuid.uuid4())
    premiere = candidat.preuve(cle)
    seconde = candidat.preuve(cle)

    assert (premiere.status_code, seconde.status_code) == (201, 200)
    assert premiere.json()["id"] == seconde.json()["id"]
    assert len(db_session.scalars(select(PreuveMetier)).all()) == 1


def test_les_preuves_sont_limitees_et_retirables(candidat: Candidat, stockage) -> None:
    for _ in range(8):
        assert candidat.preuve(type_="realisation").status_code == 201
    assert candidat.preuve().json()["code"] == "trop_de_preuves"
    fichiers = len([f for f in stockage.racine.rglob("*") if f.is_file()])

    assert candidat.retirer(candidat.dossier()["preuves"][0]["id"]).status_code == 200

    assert len(candidat.dossier()["preuves"]) == 7
    assert len([f for f in stockage.racine.rglob("*") if f.is_file()]) == fichiers - 1


def test_une_preuve_doit_etre_une_image(candidat: Candidat) -> None:
    reponse = candidat.http.post(
        "/api/v1/moi/inscription/preuves",
        data={"cle_envoi": str(uuid.uuid4()), "type": "diplome"},
        files={"fichier": ("diplome.jpg", b"%PDF-1.7 ...", "image/jpeg")},
        headers=candidat.headers,
    )

    assert reponse.json()["code"] == "format_non_accepte"
    assert candidat.dossier()["preuves"] == []


# Tant qu'il n'est pas admis


def test_un_candidat_ne_recoit_aucune_mission(terrain, candidat: Candidat) -> None:
    candidat.complet()
    candidat.envoyer()
    terrain.prendre_en_charge()
    corps = {"reparateur_id": candidat.id, "description": "Fuite"}

    reponse = terrain.http.post(
        f"{terrain.base}/offres", json=corps, headers=terrain.operateur.headers
    )

    assert reponse.json()["code"] == "reparateur_non_valide"


# Examiner


def test_ladmin_voit_tout_le_dossier(client, candidat: Candidat, examen: Examen) -> None:
    candidat.complet()
    candidat.envoyer()

    dossier = examen.dossier()
    assert (dossier["nom"], dossier["telephone"]) == ("Ibrahim Traoré", "+2250505050505")
    assert dossier["reference_nom"] == "Mamadou Koné"
    preuve = dossier["preuves"][0]["id"]
    for url in (f"{examen.base}/piece-identite", f"{examen.base}/preuves/{preuve}"):
        reponse = client.get(url, headers=examen.headers)
        assert reponse.headers["content-type"] == "image/jpeg"

    liste = client.get("/api/v1/reparateurs?statut=a_examiner", headers=examen.headers).json()
    assert [r["id"] for r in liste] == [candidat.id]


def test_loperateur_ne_voit_ni_les_preuves_ni_la_reference(
    client, creer_compte, candidat: Candidat, examen: Examen
) -> None:
    operateur = creer_compte(Role.OPERATEUR)

    assert client.get(f"{examen.base}/dossier", headers=operateur.headers).status_code == 403
    liste = client.get("/api/v1/reparateurs", headers=operateur.headers)
    assert "Mamadou" not in liste.text and "0707070707" not in liste.text


def test_valider_exige_toujours_contrat_et_identite(candidat: Candidat, examen: Examen) -> None:
    candidat.complet()
    candidat.envoyer()

    reponse = examen.valider()
    assert reponse.json()["code"] == "dossier_incomplet"
    assert "contrat signé" in reponse.json()["detail"]

    examen.verifier_les_papiers()
    assert examen.valider().json()["statut"] == "valide"
    assert candidat.dossier()["statut"] == "valide"
    assert candidat.document("photo").json()["code"] == "dossier_ferme"


def test_un_dossier_non_envoye_ne_se_valide_pas(candidat: Candidat, examen: Examen) -> None:
    candidat.complet()
    examen.verifier_les_papiers()

    assert examen.valider().json()["code"] == "dossier_non_envoye"


def test_suspendre_ne_permet_pas_de_valider_sans_documents(
    client, candidat: Candidat, examen: Examen
) -> None:
    client.post(f"{examen.base}/suspendre", headers=examen.headers)
    examen.verifier_les_papiers()

    assert "preuve du métier" in examen.valider().json()["detail"]


def test_refuse_puis_corrige_et_renvoye(candidat: Candidat, examen: Examen) -> None:
    candidat.complet()
    candidat.envoyer()
    examen.verifier_les_papiers()

    assert examen.refuser().json()["statut"] == "refuse"
    dossier = candidat.dossier()
    assert dossier["motif_refus"] == "Pièce d'identité illisible"
    assert examen.valider().json()["code"] == "dossier_non_envoye"

    assert candidat.document("piece-identite").status_code == 200
    # La nouvelle pièce n'a pas encore été vérifiée.
    assert examen.dossier()["identite_verifiee_le"] is None
    envoye = candidat.envoyer().json()
    assert (envoye["statut"], envoye["motif_refus"]) == ("a_examiner", None)


def test_un_reparateur_admis_ne_se_refuse_pas(candidat: Candidat, examen: Examen) -> None:
    candidat.complet()
    candidat.envoyer()
    examen.verifier_les_papiers()
    examen.valider()

    assert examen.refuser().json()["code"] == "refus_impossible"


def test_la_fiche_creee_par_ladmin_se_valide_comme_avant(
    client, admin, creer_compte, db_session
) -> None:
    compte = creer_compte(Role.REPARATEUR)
    base = f"/api/v1/admin/reparateurs/{compte.utilisateur.id}"
    dates = {"contrat_signe_le": "2026-11-01", "identite_verifiee_le": "2026-11-02"}
    client.patch(base, json=dates, headers=admin.headers)

    assert client.post(f"{base}/valider", headers=admin.headers).json()["statut"] == "valide"
    assert db_session.get(Reparateur, compte.utilisateur.id).inscrit_le is None
