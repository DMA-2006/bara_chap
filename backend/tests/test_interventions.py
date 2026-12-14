"""Affectation, remplacement, preuves et validation (T07 à T10, T13, RG8, RG9)."""

import uuid
from datetime import datetime, timedelta

import pytest
from sqlalchemy.exc import IntegrityError

from app.modules.comptes.models import Role
from app.modules.echanges.models import Phase, PieceJointe, TypePiece
from app.modules.interventions import service
from tests.terrain import LIEU, DossierTerrain, creneau


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    return terrain


def code(reponse) -> tuple[int, str]:
    return reponse.status_code, reponse.json().get("code")


def suspendre(d: DossierTerrain, reparateur) -> None:
    url = f"/api/v1/admin/reparateurs/{reparateur.utilisateur.id}/suspendre"
    d.http.post(url, headers=d.admin.headers)


def interventions(d: DossierTerrain) -> list[dict]:
    return d.http.get(f"{d.base}/interventions", headers=d.operateur.headers).json()


# Affectation


def test_le_reparateur_affecte_recoit_le_lieu(d: DossierTerrain) -> None:
    intervention_id = d.affectee()

    mission = d.mission(intervention_id)

    assert d.demande()["statut"] == "AFFECTEE"
    assert mission["etat"] == "affectee"
    assert mission["lieu"] == {
        **LIEU,
        "entreprise_nom": d.demande()["entreprise_nom"],
        "lien_carte": "https://www.google.com/maps/dir/?api=1&destination=5.336400%2C-3.974100",
    }
    assert (mission["prix_main_oeuvre"], mission["prix_materiaux"]) == (30_000, 12_000)
    assert mission["photos_requises"] == 2
    assert "Jardins" not in str(mission)  # la description du client reste chez BARA'CHAP


def test_le_client_voit_qui_vient(d: DossierTerrain) -> None:
    d.affectee()

    vue = d.vue_client()
    photo = d.http.get(f"{d.base}/intervention/photo-reparateur", headers=d.cliente.headers)

    assert vue["reparateur_nom"] == d.premier.utilisateur.nom
    assert vue["a_une_photo"] and photo.status_code == 200
    assert photo.headers["content-type"] == "image/jpeg"
    assert d.premier.utilisateur.telephone not in str(vue)
    assert d.premier.utilisateur.email not in str(vue)
    assert "cout_total" not in vue and "reparateur_id" not in vue


def test_un_autre_client_ne_voit_pas_qui_vient(d: DossierTerrain, creer_compte) -> None:
    d.affectee()
    intrus = creer_compte(Role.CLIENT)

    for chemin in ("intervention", "intervention/photo-reparateur"):
        assert d.http.get(f"{d.base}/{chemin}", headers=intrus.headers).status_code == 404


def test_pas_dintervention_avant_laffectation(d: DossierTerrain) -> None:
    d.acceptee()

    assert d.http.get(f"{d.base}/intervention", headers=d.cliente.headers).status_code == 404
    assert d.http.get("/api/v1/moi/interventions", headers=d.premier.headers).json() == []


@pytest.mark.parametrize(
    ("manque", "attendu"),
    [
        ("acompte", "transition_interdite"),
        ("photo", "photo_manquante"),
        ("lieu", "localisation_manquante"),
        ("réparateur en règle", "reparateur_non_valide"),
    ],
)
def test_conditions_daffectation(d: DossierTerrain, manque: str, attendu: str) -> None:
    if manque == "acompte":
        d.accord()
    else:
        d.acceptee()
    if manque != "photo":
        d.donner_photo(d.premier)
    if manque != "lieu":
        d.localiser()
    if manque == "réparateur en règle":
        suspendre(d, d.premier)

    reponse = d.affecter()

    assert code(reponse) == (409, attendu)
    assert interventions(d) == []


@pytest.mark.parametrize(
    "champs",
    [
        creneau(-48),
        creneau(24, -1),
        {"creneau_debut": "2030-01-01T09:00:00", "creneau_fin": "2030-01-01T11:00:00"},
        {"reparateur_id": str(uuid.uuid4())},
    ],
    ids=["passé", "à l'envers", "sans fuseau", "champ inconnu"],
)
def test_creneau_invalide(d: DossierTerrain, champs) -> None:
    d.acceptee()
    d.donner_photo(d.premier)
    d.localiser()

    assert d.affecter(**champs).status_code == 422
    assert d.demande()["statut"] == "ACCEPTEE"


def test_une_seule_affectation(d: DossierTerrain) -> None:
    d.affectee()

    assert d.affecter().status_code == 409
    assert len(interventions(d)) == 1


@pytest.mark.parametrize(
    "changement",
    [
        {"latitude": None},
        {"latitude": None, "longitude": None, "adresse": None},
        {"latitude": 95},
        {"contact_nom": " "},
        {"contact_telephone": "appelez-moi"},
        {"commune": "cocody"},
    ],
)
def test_lieu_invalide(d: DossierTerrain, changement) -> None:
    assert d.localiser(**changement).status_code == 422


@pytest.mark.parametrize(
    ("latitude", "longitude"),
    [
        (-90, -180),  # les valeurs d'exemple de Swagger
        (48.8566, 2.3522),  # Paris
        (-3.9741, 5.3364),  # latitude et longitude inversées
        (5.3364, 15.0),  # Cameroun
        (7.5399, -11.5),  # trop à l'ouest : Guinée
    ],
)
def test_position_hors_du_pays_refusee(d: DossierTerrain, latitude, longitude) -> None:
    reponse = d.localiser(latitude=latitude, longitude=longitude)

    assert code(reponse) == (422, "position_hors_pays")


@pytest.mark.parametrize(
    ("latitude", "longitude"),
    [
        (5.4946, -4.0518),  # Anyama
        (5.2557, -3.9262),  # Port-Bouët
        (6.8276, -5.2893),  # Yamoussoukro
        (7.6906, -5.0366),  # Bouaké
        (9.4580, -5.6294),  # Korhogo
    ],
)
def test_position_ailleurs_en_cote_divoire_acceptee(d: DossierTerrain, latitude, longitude) -> None:
    assert d.localiser(latitude=latitude, longitude=longitude).status_code == 200


def test_une_adresse_suffit_sans_position(d: DossierTerrain) -> None:
    reponse = d.localiser(latitude=None, longitude=None)

    assert reponse.status_code == 200
    assert reponse.json()["adresse"] == LIEU["adresse"]
    lu = d.http.get(f"{d.base}/localisation", headers=d.cliente.headers)
    assert lu.json() == reponse.json()


def test_sans_position_pas_de_lien_de_carte(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    assert d.localiser(latitude=None, longitude=None, compte=d.operateur).status_code == 200

    assert d.mission(intervention_id)["lieu"]["lien_carte"] is None


def test_le_lieu_change_jusquau_debut_des_travaux(d: DossierTerrain) -> None:
    intervention_id = d.affectee()

    assert d.localiser(adresse="Bâtiment B", compte=d.operateur).status_code == 200
    assert d.mission(intervention_id)["lieu"]["adresse"] == "Bâtiment B"

    d.photos(intervention_id, "avant")
    d.agir(intervention_id, "demarrer")
    assert code(d.localiser()) == (409, "localisation_figee")


def test_changer_le_creneau(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    url = f"{d.base}/creneau"
    nouveau = creneau(72)

    reponse = d.http.put(url, json=nouveau, headers=d.operateur.headers)

    assert reponse.status_code == 200
    lu = datetime.fromisoformat(d.mission(intervention_id)["creneau_debut"])
    assert lu == datetime.fromisoformat(nouveau["creneau_debut"])
    d.photos(intervention_id, "avant")
    d.agir(intervention_id, "demarrer")
    assert d.http.put(url, json=creneau(96), headers=d.operateur.headers).status_code == 409


# Remplacement


def test_le_reparateur_remplace_perd_lacces(d: DossierTerrain) -> None:
    piece = d.ajouter_photo()
    d.prendre_en_charge()
    offre = d.consulter(d.premier, piece_ids=[piece]).json()["id"]
    d.proposer(d.premier, offre)
    devis = d.envoyer_devis(offre, 60_000).json()
    d.repondre(devis["id"], "accepter")
    d.payer(devis["acompte"])
    d.donner_photo(d.premier)
    d.localiser()
    intervention_id = d.affecter().json()["id"]
    [preuve] = d.photos(intervention_id, "avant", 1)

    reponse = d.desaffecter()

    assert (reponse.status_code, reponse.json()["etat"]) == (200, "annulee")
    assert d.demande()["statut"] == "ACCEPTEE"
    assert d.journal()[-1]["motif"] == "Absent au rendez-vous"
    mission = d.mission(intervention_id)
    assert (mission["lieu"], mission["description"]) == (None, None)
    assert (mission["pieces"], mission["photos_avant"]) == ([], [])
    assert d.telecharger(d.premier, piece) == 404
    assert d.telecharger(d.premier, preuve) == 404
    assert code(d.agir(intervention_id, "demarrer")) == (409, "intervention_annulee")
    assert d.preuve(intervention_id, "avant").status_code == 409
    assert d.http.get(f"{d.base}/intervention", headers=d.cliente.headers).status_code == 404


def remplacer(d: DossierTerrain, main_oeuvre: int) -> str:
    """Le premier se désiste ; le second est consulté et envoie son prix."""
    d.affectee()
    d.desaffecter()
    offre_id = d.offre_chiffree(d.second, main_oeuvre=main_oeuvre)
    d.donner_photo(d.second)
    return offre_id


def test_remplacement(d: DossierTerrain) -> None:
    offre_id = remplacer(d, main_oeuvre=32_000)
    assert code(d.affecter()) == (409, "offre_a_choisir")

    reponse = d.affecter(offre_id=offre_id)

    assert reponse.status_code == 201, reponse.text
    assert reponse.json()["cout_total"] == 44_000
    assert reponse.json()["derogation_motif"] is None
    assert d.devis(d.cliente)[0]["prix_client"] == 60_000  # inchangé pour le client
    assert d.vue_client()["reparateur_nom"] == d.second.utilisateur.nom
    assert [i["etat"] for i in interventions(d)] == ["annulee", "affectee"]


def test_les_photos_du_remplace_ne_comptent_pas(d: DossierTerrain) -> None:
    premiere = d.affectee()
    d.photos(premiere, "avant")
    d.desaffecter()
    offre_id = d.offre_chiffree(d.second)
    d.donner_photo(d.second)
    seconde = d.affecter(offre_id=offre_id).json()["id"]

    reponse = d.agir(seconde, "demarrer", d.second)

    assert code(reponse) == (409, "photos_insuffisantes")
    assert d.agir(seconde, "demarrer", d.premier).status_code == 404


@pytest.mark.parametrize(
    ("qui", "motif", "attendu"),
    [
        ("operateur", None, (409, "marge_insuffisante")),
        ("operateur", "Urgence", (403, "derogation_reservee_admin")),
        ("admin", None, (409, "marge_insuffisante")),
        ("admin", "Urgence", (201, None)),
    ],
)
def test_remplacant_trop_cher(d: DossierTerrain, qui, motif, attendu) -> None:
    offre_id = remplacer(d, main_oeuvre=40_000)  # 52 000 F de coût pour 60 000 F
    champs = {"derogation_motif": motif} if motif else {}

    reponse = d.affecter(getattr(d, qui), offre_id=offre_id, **champs)

    assert code(reponse) == attendu
    if reponse.status_code == 201:
        assert reponse.json()["derogation_par"] == str(d.admin.utilisateur.id)


def test_reconsulter_le_reparateur_qui_sest_desiste(d: DossierTerrain) -> None:
    d.affectee()
    d.desaffecter()

    reponse = d.consulter(d.premier)

    assert (reponse.status_code, reponse.json()["statut"]) == (200, "sollicitee")


def test_changer_de_reparateur_avant_laffectation(d: DossierTerrain) -> None:
    d.acceptee()
    retenue = d.offres()[0]["id"]
    # Tant qu'un réparateur est retenu, on n'en consulte pas d'autre.
    assert code(d.consulter(d.second)) == (409, "consultation_close")

    url = f"{d.base}/offres/{retenue}/refuser"
    assert d.http.post(url, headers=d.operateur.headers).status_code == 200
    offre_id = d.offre_chiffree(d.second)
    d.donner_photo(d.second)
    d.localiser()

    assert d.affecter(offre_id=offre_id).status_code == 201


def test_on_ne_remplace_pas_loffre_retenue_sans_lecarter(d: DossierTerrain) -> None:
    d.acceptee()
    d.donner_photo(d.premier)
    d.localiser()

    assert code(d.affecter(offre_id=str(uuid.uuid4()))) == (409, "offre_retenue")


@pytest.mark.parametrize("etape", ["acceptée", "en cours"])
def test_desaffecter_seulement_avant_les_travaux(d: DossierTerrain, etape) -> None:
    if etape == "en cours":
        d.en_cours()
    else:
        d.acceptee()

    assert d.desaffecter().status_code == 409


def test_lacompte_doit_etre_encaisse_pour_affecter(d: DossierTerrain) -> None:
    d.acceptee()
    d.donner_photo(d.premier)
    d.localiser()
    [acompte] = d.http.get(f"{d.base}/paiements", headers=d.admin.headers).json()
    url = f"{d.base}/paiements/{acompte['id']}/annuler"
    assert d.http.post(url, json={"motif": "Chèque rejeté"}, headers=d.admin.headers).is_success

    assert code(d.affecter()) == (409, "acompte_incomplet")
    d.payer(acompte["montant"])
    assert d.affecter().status_code == 201


def test_reconsulter_ne_change_pas_les_missions_passees(d: DossierTerrain) -> None:
    # Reconsulter remet l'offre à zéro : la mission retirée garde ses propres prix.
    d.affectee()
    d.desaffecter()
    assert d.consulter(d.premier).status_code == 200

    [retiree] = interventions(d)
    assert retiree["cout_total"] == 42_000
    reponse = d.http.get("/api/v1/moi/interventions", headers=d.premier.headers)
    assert reponse.status_code == 200
    assert (reponse.json()[0]["prix_main_oeuvre"], reponse.json()[0]["prix_materiaux"]) == (
        30_000,
        12_000,
    )


# Preuves et travaux


@pytest.mark.parametrize("nombre", [0, 1])
def test_deux_photos_avant_de_commencer(d: DossierTerrain, nombre: int) -> None:
    intervention_id = d.affectee()
    d.photos(intervention_id, "avant", nombre)

    reponse = d.agir(intervention_id, "demarrer")

    assert code(reponse) == (409, "photos_insuffisantes")
    assert d.demande()["statut"] == "AFFECTEE"


def test_deux_photos_apres_pour_terminer(d: DossierTerrain) -> None:
    intervention_id = d.en_cours()
    d.photos(intervention_id, "apres", 1)
    assert code(d.agir(intervention_id, "terminer")) == (409, "photos_insuffisantes")

    d.photos(intervention_id, "apres", 1)
    reponse = d.agir(intervention_id, "terminer")

    assert reponse.json()["etat"] == "preuves_envoyees"
    assert d.demande()["statut"] == "PREUVES_ENVOYEES"
    assert d.agir(intervention_id, "terminer").status_code == 200  # renvoi


def test_le_nombre_de_photos_est_un_parametre(d: DossierTerrain) -> None:
    d.regler("preuves_photos_min", 1)
    intervention_id = d.affectee()
    d.photos(intervention_id, "avant", 1)

    assert d.agir(intervention_id, "demarrer").status_code == 200
    assert d.agir(intervention_id, "demarrer").status_code == 200  # renvoi


def test_chaque_photo_a_son_moment(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    assert d.preuve(intervention_id, "apres").status_code == 409

    d.photos(intervention_id, "avant")
    d.agir(intervention_id, "demarrer")
    # Impossible d'ajouter un « avant » une fois les travaux commencés.
    assert d.preuve(intervention_id, "avant").status_code == 409


def test_photo_renvoyee_sans_doublon(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    cle = str(uuid.uuid4())
    premiere = d.preuve(intervention_id, "avant", cle=cle)

    repetee = d.preuve(intervention_id, "avant", cle=cle)

    assert (premiere.status_code, repetee.status_code) == (201, 200)
    assert repetee.json() == premiere.json()
    assert premiere.json()["phase"] == "avant" and premiere.json()["cree_le"]
    assert code(d.preuve(intervention_id, "apres", cle=cle)) == (409, "cle_envoi_reutilisee")
    # La dernière photo peut être renvoyée après le démarrage.
    d.photos(intervention_id, "avant", 1)
    d.agir(intervention_id, "demarrer")
    assert d.preuve(intervention_id, "avant", cle=cle).status_code == 200


def test_une_preuve_est_une_photo(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    vocal = b"OggS\x00\x02" + b"\x00" * 200

    reponse = d.preuve(intervention_id, "avant", contenu=vocal)

    assert code(reponse) == (422, "photo_attendue")


def test_dix_photos_au_plus_par_moment(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    d.photos(intervention_id, "avant", 10)

    assert code(d.preuve(intervention_id, "avant")) == (409, "trop_de_fichiers")


def test_un_autre_reparateur_na_pas_acces(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    [piece] = d.photos(intervention_id, "avant", 1)
    url = f"/api/v1/moi/interventions/{intervention_id}"

    assert d.http.get(url, headers=d.second.headers).status_code == 404
    assert d.preuve(intervention_id, "avant", d.second).status_code == 404
    for action in ("demarrer", "terminer"):
        assert d.agir(intervention_id, action, d.second).status_code == 404
    assert d.complement(intervention_id, d.second).status_code == 404
    assert d.telecharger(d.second, piece) == 404
    assert d.telecharger(d.premier, piece) == 200


def test_un_reparateur_suspendu_ne_peut_plus_agir(d: DossierTerrain) -> None:
    intervention_id = d.affectee()
    suspendre(d, d.premier)

    assert d.http.get("/api/v1/moi/interventions", headers=d.premier.headers).json() == []
    assert d.preuve(intervention_id, "avant").status_code == 404


def test_le_client_voit_les_preuves_une_fois_envoyees(d: DossierTerrain) -> None:
    intervention_id = d.en_cours()
    [apres, _] = d.photos(intervention_id, "apres")

    assert d.vue_client()["photos_avant"] == []
    assert d.telecharger(d.cliente, apres) == 404

    d.agir(intervention_id, "terminer")

    vue = d.vue_client()
    assert (len(vue["photos_avant"]), len(vue["photos_apres"])) == (2, 2)
    assert d.telecharger(d.cliente, apres) == 200
    # Elles ne se mêlent pas aux fichiers de la demande.
    fichiers = d.http.get(f"{d.base}/pieces-jointes", headers=d.cliente.headers).json()
    assert fichiers == []


def test_la_base_refuse_une_preuve_sans_intervention(d: DossierTerrain, db_session) -> None:
    db_session.add(
        PieceJointe(
            demande_id=uuid.UUID(d.id),
            auteur_id=d.premier.utilisateur.id,
            cle_envoi=uuid.uuid4(),
            type=TypePiece.PHOTO,
            phase=Phase.AVANT,
            cle_stockage="x/y.jpg",
            type_mime="image/jpeg",
            taille=1,
        )
    )

    with pytest.raises(IntegrityError, match="ck_piece_jointe_preuve_rattachee"):
        db_session.commit()


# Validation


def test_validation_par_le_client(d: DossierTerrain) -> None:
    intervention_id = d.preuves_envoyees()
    attente = d.vue_client()
    delai = datetime.fromisoformat(attente["validation_auto_le"]) - datetime.fromisoformat(
        attente["fin_le"]
    )
    assert delai == timedelta(hours=48)

    reponse = d.valider()

    assert reponse.status_code == 200
    vue = reponse.json()
    assert (vue["etat"], vue["mode_validation"]) == ("validee", "client")
    garantie = datetime.fromisoformat(vue["fin_garantie_le"]) - datetime.fromisoformat(
        vue["validee_le"]
    )
    assert garantie == timedelta(days=30)
    assert vue["validation_auto_le"] is None
    assert d.demande()["statut"] == "VALIDEE"
    assert d.journal()[-1]["auteur_id"] == str(d.cliente.utilisateur.id)
    assert d.valider().json() == vue  # renvoi
    # La mission finie, le réparateur n'a plus l'adresse.
    assert d.mission(intervention_id)["lieu"] is None


def test_la_duree_de_garantie_est_un_parametre(d: DossierTerrain) -> None:
    d.preuves_envoyees()
    d.regler("garantie_jours", 90)

    vue = d.valider().json()

    garantie = datetime.fromisoformat(vue["fin_garantie_le"]) - datetime.fromisoformat(
        vue["validee_le"]
    )
    assert garantie == timedelta(days=90)


def test_rien_a_valider_avant_les_preuves(d: DossierTerrain, creer_compte) -> None:
    d.en_cours()

    assert d.valider().status_code == 409
    assert d.valider(creer_compte(Role.CLIENT)).status_code == 404


def test_validation_automatique(d: DossierTerrain, db_session) -> None:
    intervention_id = d.preuves_envoyees()

    d.faire_vieillir(intervention_id, 47)
    assert service.valider_les_interventions_echues(db_session).traites == 0
    d.faire_vieillir(intervention_id, 49)
    assert service.valider_les_interventions_echues(db_session).traites == 1
    assert service.valider_les_interventions_echues(db_session).traites == 0

    vue = d.vue_client()
    assert (vue["etat"], vue["mode_validation"]) == ("validee", "auto")
    derniere = d.journal()[-1]
    assert (derniere["auteur_id"], derniere["motif"]) == (None, "Sans réponse du client")
    assert d.valider().json()["mode_validation"] == "auto"


def test_pas_de_validation_automatique_avant_les_preuves(d: DossierTerrain, db_session) -> None:
    d.en_cours()
    d.regler("validation_auto_heures", 1)

    assert service.valider_les_interventions_echues(db_session).traites == 0
