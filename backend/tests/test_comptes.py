import pytest
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.cli import creer_admin, definir_mot_de_passe
from app.core.errors import ErreurMetier
from app.modules.comptes.models import Role, Utilisateur
from app.modules.reparateurs.models import Reparateur, StatutReparateur

REPARATEUR = {
    "email": "yao.kouassi@exemple.ci",
    "telephone": "0505050505",
    "nom": "Yao Kouassi",
    "metiers": ["climatisation", "electricite"],
    "communes": ["cocody", "marcory"],
    "numero_paiement": "0505050505",
}


@pytest.fixture
def admin(creer_compte):
    return creer_compte(Role.ADMIN)


def creer_reparateur(client, admin, **changements):
    return client.post(
        "/api/v1/admin/reparateurs", json={**REPARATEUR, **changements}, headers=admin.headers
    )


def test_nouveau_reparateur_en_attente(client, admin) -> None:
    reponse = creer_reparateur(client, admin)

    assert reponse.status_code == 201
    assert reponse.json()["statut"] == "en_attente"
    assert reponse.json()["telephone"] == "+2250505050505"


def test_validation_exige_contrat_et_identite(client, admin) -> None:
    base = f"/api/v1/admin/reparateurs/{creer_reparateur(client, admin).json()['id']}"

    reponse = client.post(f"{base}/valider", headers=admin.headers)
    assert reponse.status_code == 409
    assert "contrat signé" in reponse.json()["detail"]

    client.patch(base, json={"contrat_signe_le": "2026-11-01"}, headers=admin.headers)
    assert client.post(f"{base}/valider", headers=admin.headers).status_code == 409

    client.patch(base, json={"identite_verifiee_le": "2026-11-02"}, headers=admin.headers)
    reponse = client.post(f"{base}/valider", headers=admin.headers)
    assert reponse.status_code == 200
    assert reponse.json()["statut"] == "valide"

    reponse = client.post(f"{base}/suspendre", headers=admin.headers)
    assert reponse.json()["statut"] == "suspendu"


def test_la_base_refuse_un_reparateur_valide_sans_contrat(db_session, creer_compte) -> None:
    compte = creer_compte(Role.REPARATEUR)
    fiche = db_session.get(Reparateur, compte.utilisateur.id)
    fiche.statut = StatutReparateur.VALIDE

    with pytest.raises(IntegrityError, match="ck_reparateur_validation_complete"):
        db_session.commit()


def test_le_reparateur_ne_voit_pas_sa_notation(client, creer_compte) -> None:
    compte = creer_compte(Role.REPARATEUR)

    moi = client.get("/api/v1/moi", headers=compte.headers).json()

    assert moi["reparateur"]["metiers"] == ["plomberie"]
    assert "score_interne" not in moi["reparateur"]
    assert moi["entreprise"] is None


def test_adresse_unique_entre_tous_les_roles(client, admin) -> None:
    reponse = creer_reparateur(client, admin, email=admin.utilisateur.email.upper())

    assert reponse.status_code == 409
    assert reponse.json()["code"] == "email_deja_utilise"


def test_un_telephone_peut_servir_a_deux_comptes(client, admin) -> None:
    reponse = creer_reparateur(client, admin, telephone=admin.utilisateur.telephone)

    assert reponse.status_code == 201


@pytest.mark.parametrize(
    "changements",
    [
        {"metiers": []},
        {"metiers": ["astrologie"]},
        {"communes": ["paris"]},
        {"contrat_signe_le": "2999-01-01"},
        {"statut": "valide"},
        {"score_interne": 100},
    ],
)
def test_saisies_refusees(client, admin, changements) -> None:
    assert creer_reparateur(client, admin, **changements).status_code == 422


def test_recherche_par_metier_commune_et_statut(client, admin, creer_compte) -> None:
    creer_compte(Role.REPARATEUR)  # plomberie à Cocody
    creer_reparateur(client, admin)  # climatisation et électricité, Cocody et Marcory

    def noms(**filtres) -> list[str]:
        reponse = client.get("/api/v1/reparateurs", params=filtres, headers=admin.headers)
        assert reponse.status_code == 200
        return [r["nom"] for r in reponse.json()]

    assert noms(metier="climatisation") == ["Yao Kouassi"]
    assert len(noms(commune="cocody")) == 2
    assert noms(commune="marcory", metier="plomberie") == []
    assert noms(statut="valide") == []


def test_ladmin_cree_un_operateur_mais_pas_un_client(client, admin) -> None:
    corps = {
        "email": "fatou@exemple.ci",
        "telephone": "0102030405",
        "nom": "Fatou",
        "role": "operateur",
    }
    url = "/api/v1/admin/utilisateurs"

    assert client.post(url, json=corps, headers=admin.headers).status_code == 201
    refuse = {**corps, "email": "autre@exemple.ci", "role": "client"}
    assert client.post(url, json=refuse, headers=admin.headers).status_code == 422


def test_ladmin_ne_peut_pas_se_desactiver(client, admin) -> None:
    reponse = client.patch(
        f"/api/v1/admin/utilisateurs/{admin.utilisateur.id}",
        json={"actif": False},
        headers=admin.headers,
    )

    assert reponse.status_code == 409


def test_le_client_modifie_son_entreprise_mais_pas_son_plafond(client, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    url = "/api/v1/moi/entreprise"

    reponse = client.patch(url, json={"adresse": "Zone 4"}, headers=compte.headers)
    assert reponse.json()["adresse"] == "Zone 4"
    assert reponse.json()["nom"].startswith("Boutique")

    reponse = client.patch(url, json={"plafond_encours": 10_000_000}, headers=compte.headers)
    assert reponse.status_code == 422


def test_un_client_ne_touche_que_son_entreprise(client, admin, creer_compte) -> None:
    premier, second = creer_compte(Role.CLIENT), creer_compte(Role.CLIENT)
    client.patch("/api/v1/moi/entreprise", json={"nom": "Nouveau"}, headers=premier.headers)

    autre = client.get("/api/v1/moi", headers=second.headers).json()["entreprise"]

    assert autre["nom"] != "Nouveau"


def test_le_personnel_voit_les_membres_et_le_plafond(client, admin, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)

    entreprise = client.get("/api/v1/entreprises", headers=admin.headers).json()[0]

    assert entreprise["plafond_encours"] == 300_000
    assert entreprise["membres"][0]["telephone"] == compte.utilisateur.telephone


def test_le_parametre_sapplique_aux_nouveaux_clients(client, admin, creer_compte) -> None:
    creer_compte(Role.CLIENT, nom="ancien")
    url = "/api/v1/admin/parametres/plafond_encours_defaut"
    assert client.put(url, json={"valeur": 500_000}, headers=admin.headers).status_code == 200
    creer_compte(Role.CLIENT, nom="nouveau")

    entreprises = client.get("/api/v1/entreprises", headers=admin.headers).json()
    plafonds = {e["membres"][0]["nom"]: e["plafond_encours"] for e in entreprises}

    assert plafonds == {"ancien": 300_000, "nouveau": 500_000}


@pytest.mark.parametrize("valeur", [-1, 1.5, "300000", True])
def test_parametre_invalide(client, admin, valeur) -> None:
    url = "/api/v1/admin/parametres/plafond_encours_defaut"

    assert client.put(url, json={"valeur": valeur}, headers=admin.headers).status_code == 422


def test_commande_de_creation_du_premier_admin(db_session) -> None:
    creer_admin(db_session, "Premier@Exemple.ci", "07 09 09 09 09", "Premier Admin")

    admin = db_session.scalar(select(Utilisateur))
    assert (admin.email, admin.telephone, admin.role) == (
        "premier@exemple.ci",
        "+2250709090909",
        Role.ADMIN,
    )
    with pytest.raises(ErreurMetier):
        creer_admin(db_session, "premier@exemple.ci", "0709090909", "Doublon")


def test_admin_cree_avec_mot_de_passe_peut_se_connecter(client, db_session) -> None:
    creer_admin(db_session, "chef@exemple.ci", "0709090908", "Chef", "Plateau2026")
    corps = {"email": "chef@exemple.ci", "mot_de_passe": "Plateau2026"}
    assert client.post("/api/v1/auth/connexion", json=corps).status_code == 200


def test_mot_de_passe_trop_faible_refuse_en_ligne_de_commande(db_session) -> None:
    with pytest.raises(ValidationError):
        creer_admin(db_session, "chef@exemple.ci", "0709090908", "Chef", "court")


def test_definir_mot_de_passe_debloque_le_compte(client, db_session, creer_compte) -> None:
    compte = creer_compte(Role.CLIENT)
    email = compte.utilisateur.email
    definir_mot_de_passe(db_session, email.upper(), "Lagune2026")
    corps = {"email": email, "mot_de_passe": "Lagune2026"}
    assert client.post("/api/v1/auth/connexion", json=corps).status_code == 200
    with pytest.raises(ErreurMetier):
        definir_mot_de_passe(db_session, "personne@exemple.ci", "Lagune2026")


def test_definir_mot_de_passe_ferme_les_connexions_ouvertes(
    client, db_session, creer_compte
) -> None:
    compte = creer_compte(Role.CLIENT)
    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 200

    definir_mot_de_passe(db_session, compte.utilisateur.email, "Lagune2026")

    # L'ancien jeton ne vaut plus rien ; le nouveau mot de passe ouvre une session.
    assert client.get("/api/v1/moi", headers=compte.headers).status_code == 401
    corps = {"email": compte.utilisateur.email, "mot_de_passe": "Lagune2026"}
    assert client.post("/api/v1/auth/connexion", json=corps).status_code == 200


def test_les_parametres_donnent_leurs_bornes(client, admin) -> None:
    parametres = client.get("/api/v1/admin/parametres", headers=admin.headers).json()
    heures = {p["cle"]: (p["minimum"], p["maximum"]) for p in parametres}

    assert heures["heure_ouverture"] == (0, 12)
    assert heures["marge_min_taux"] == (0, 700)


def test_ladmin_cherche_un_compte_par_nom_email_ou_telephone(client, admin, creer_compte) -> None:
    cible = creer_compte(Role.CLIENT, nom="Mariam Diabaté")
    creer_compte(Role.CLIENT, nom="Koffi Jean")
    url = "/api/v1/admin/utilisateurs"

    def noms(q: str) -> list[str]:
        reponse = client.get(url, params={"q": q}, headers=admin.headers)
        assert reponse.status_code == 200, reponse.text
        return [u["nom"] for u in reponse.json()]

    assert noms("mariam") == ["Mariam Diabaté"]
    assert noms(cible.utilisateur.email.upper()) == ["Mariam Diabaté"]
    assert noms(cible.utilisateur.telephone[-6:]) == ["Mariam Diabaté"]
    # Les jokers SQL sont pris à la lettre.
    assert noms("%") == []
    assert noms("_") == []


def test_ladmin_voit_le_nombre_de_comptes_par_role(client, admin, creer_compte) -> None:
    creer_compte(Role.CLIENT)
    desactive = creer_compte(Role.CLIENT)
    creer_compte(Role.REPARATEUR)
    client.patch(
        f"/api/v1/admin/utilisateurs/{desactive.utilisateur.id}",
        json={"actif": False},
        headers=admin.headers,
    )

    comptes = client.get("/api/v1/admin/utilisateurs/comptes", headers=admin.headers).json()

    assert comptes["par_role"]["client"] == 2
    assert comptes["par_role"]["reparateur"] == 1
    assert comptes["par_role"]["admin"] == 1
    assert comptes["par_role"]["operateur"] == 0
    assert comptes["total"] == 4
    assert comptes["desactives"] == 1
