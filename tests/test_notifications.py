"""Notifications par e-mail : qui est prévenu, de quoi, et ce qui se passe quand l'envoi échoue."""

import pytest
from sqlalchemy import select, update

from app.main import app
from app.modules.auth.courriel import get_envoi_courriel
from app.modules.comptes.models import Role, Utilisateur
from app.modules.notifications import service
from app.modules.notifications.models import Evenement, Issue, Notification
from tests.conftest import CourrielMemoire
from tests.terrain import DossierTerrain


class CourrielEnPanne:
    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        raise OSError("serveur injoignable")


def recus(boite: CourrielMemoire, compte) -> list[str]:
    return [
        texte for destinataire, texte in boite.messages if destinataire == compte.utilisateur.email
    ]


def notifications(db, evenement: Evenement) -> list[Notification]:
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.evenement == evenement)
            .execution_options(populate_existing=True)
        )
    )


@pytest.fixture
def panne(client):
    """Le serveur d'e-mails ne répond plus, le temps du bloc."""

    class Panne:
        def __enter__(self):
            self.avant = app.dependency_overrides[get_envoi_courriel]
            app.dependency_overrides[get_envoi_courriel] = CourrielEnPanne

        def __exit__(self, *_):
            app.dependency_overrides[get_envoi_courriel] = self.avant

    return Panne()


# Qui est prévenu, de quoi


def test_une_nouvelle_demande_previent_les_operateurs(terrain: DossierTerrain, courriel) -> None:
    (texte,) = recus(courriel, terrain.operateur)
    reference = terrain.demande()["reference"]

    assert reference in texte
    assert "Boutique" in texte and "Climatisation" in texte and "Cocody" in texte
    assert any(reference in sujet for sujet in courriel.sujets)
    # Des opérateurs sont là : l'administrateur et la cliente ne reçoivent rien.
    assert recus(courriel, terrain.admin) == recus(courriel, terrain.cliente) == []
    (notification,) = notifications(terrain.db, Evenement.NOUVELLE_DEMANDE)
    assert (notification.issue, notification.destinataires) == (Issue.ENVOYEE, 1)


def test_sans_operateur_l_administrateur_est_prevenu(creer_compte, creer_demande, courriel) -> None:
    cliente, admin = creer_compte(Role.CLIENT), creer_compte(Role.ADMIN)

    creer_demande(cliente, urgence="critique")

    (texte,) = recus(courriel, admin)
    assert "Urgence : critique" in texte
    assert "(CRITIQUE)" in courriel.sujets[-1]


def test_une_demande_renvoyee_ne_previent_qu_une_fois(
    terrain: DossierTerrain, courriel, creer_demande
) -> None:
    cle = "8f9b8a43-2f41-4a7e-9a0a-3c1b3f7f3c11"
    creer_demande(terrain.cliente, cle_envoi=cle)
    reponse = terrain.http.post(
        "/api/v1/demandes",
        json={"cle_envoi": cle, "categorie": "plomberie", "description": "Fuite"},
        headers=terrain.cliente.headers,
    )

    assert reponse.status_code == 200
    # Celle du dossier de départ, plus celle-ci : pas une de plus pour le renvoi.
    assert len(recus(courriel, terrain.operateur)) == 2


def test_le_devis_previent_le_client_sans_le_prix_du_reparateur(
    terrain: DossierTerrain, courriel
) -> None:
    devis = terrain.avec_devis(60_000)

    (texte,) = recus(courriel, terrain.cliente)
    assert "60 000 F" in texte
    assert f"{devis['acompte']:,} F".replace(",", " ") in texte
    assert "sous réserve du diagnostic" in texte
    # RG7 : ni la main-d'œuvre (30 000), ni les matériaux (12 000) du réparateur.
    assert "30 000" not in texte and "12 000" not in texte
    # Le réparateur consulté n'a reçu que la consultation : rien sur le devis.
    (consultation,) = recus(courriel, terrain.premier)
    assert "60 000" not in consultation


def test_l_affectation_previent_le_reparateur_sans_adresse_ni_prix(
    terrain: DossierTerrain, courriel
) -> None:
    terrain.affectee()

    consultation, texte = recus(courriel, terrain.premier)
    assert "votre prix" in consultation
    assert terrain.demande()["reference"] in texte
    assert "Créneau : du " in texte
    # L'adresse et le contact restent dans l'application ; le prix client n'apparaît jamais.
    assert "Palmiers" not in texte and "Zadi" not in texte
    assert "60 000" not in texte
    assert recus(courriel, terrain.second) == []


def test_les_preuves_previennent_le_client_de_l_echeance(terrain: DossierTerrain, courriel) -> None:
    terrain.preuves_envoyees()

    texte = recus(courriel, terrain.cliente)[-1]
    assert "terminé les travaux" in texte
    assert "le travail sera considéré comme validé" in texte


def test_un_travail_en_plus_previent_le_client(terrain: DossierTerrain, courriel) -> None:
    mission = terrain.en_cours()
    offre = terrain.complement(mission).json()["complements"][0]["offre_id"]
    avant = len(recus(courriel, terrain.cliente))

    reponse = terrain.envoyer_devis(offre, 15_000, objet="Remplacement du compresseur")

    assert reponse.status_code == 201, reponse.text
    texte = recus(courriel, terrain.cliente)[avant]
    assert "Remplacement du compresseur" in texte
    assert "15 000 F" in texte and "en pause" in texte


def test_une_consultation_previent_le_reparateur_sans_details(
    terrain: DossierTerrain, courriel
) -> None:
    terrain.prendre_en_charge()
    offre = terrain.consulter(terrain.premier).json()["id"]

    (texte,) = recus(courriel, terrain.premier)
    assert terrain.demande()["reference"] in texte
    assert "Climatisation" in texte and "Cocody" in texte
    # Ni la description de la panne, ni le client : il les lit dans l'application.
    assert "12 000 BTU" not in texte and "Jardins" not in texte and "Boutique" not in texte
    assert recus(courriel, terrain.second) == []

    # Une mise à jour de ce qui lui est montré ne le prévient pas une seconde fois.
    assert terrain.consulter(terrain.premier, description="Autre détail").status_code == 200
    assert len(recus(courriel, terrain.premier)) == 1
    # Il renonce, puis est consulté de nouveau : il est prévenu.
    url = f"/api/v1/moi/offres/{offre}/decliner"
    assert terrain.http.post(url, headers=terrain.premier.headers).status_code == 200
    assert terrain.consulter(terrain.premier).status_code == 200
    assert len(recus(courriel, terrain.premier)) == 2


def test_une_consultation_deja_chiffree_n_envoie_rien(
    terrain: DossierTerrain, courriel, panne
) -> None:
    terrain.prendre_en_charge()
    with panne:
        offre = terrain.consulter(terrain.premier).json()["id"]
    assert terrain.proposer(terrain.premier, offre).status_code == 200

    service.envoyer_les_notifications(terrain.db, lambda: courriel)

    assert recus(courriel, terrain.premier) == []
    (notification,) = notifications(terrain.db, Evenement.CONSULTATION)
    assert notification.issue == Issue.SANS_OBJET


def test_un_travail_en_plus_signale_previent_l_operateur_du_dossier(
    terrain: DossierTerrain, courriel, creer_compte
) -> None:
    autre = creer_compte(Role.OPERATEUR)
    mission = terrain.en_cours()
    avant = len(recus(courriel, terrain.cliente))

    assert terrain.complement(mission).status_code == 201

    texte = recus(courriel, terrain.operateur)[-1]
    assert "Compresseur à remplacer" in texte and "en pause" in texte
    assert "5 000 F" in texte and "3 000 F" in texte
    # Seul l'opérateur qui suit le dossier ; le client attend le devis complémentaire.
    assert recus(courriel, autre) == []
    assert len(recus(courriel, terrain.cliente)) == avant
    # Un renvoi identique (après une coupure) ne prévient pas une seconde fois.
    assert terrain.complement(mission).status_code == 200
    assert len(notifications(terrain.db, Evenement.COMPLEMENT_SIGNALE)) == 1


def test_une_action_refusee_ne_previent_personne(terrain: DossierTerrain, courriel) -> None:
    terrain.acceptee()
    terrain.donner_photo(terrain.premier)
    # Le lieu manque : l'affectation est refusée.
    assert terrain.affecter().status_code == 409

    # Il a reçu la consultation, pas de mission.
    assert not [t for t in recus(courriel, terrain.premier) if "mission" in t]
    assert notifications(terrain.db, Evenement.MISSION_AFFECTEE) == []


# Envoi en échec, puis rattrapage


def test_un_envoi_en_echec_est_repris_par_la_tache(
    terrain: DossierTerrain, courriel, panne
) -> None:
    with panne:
        devis = terrain.avec_devis()
    # La panne ne fait pas échouer l'action.
    assert devis["statut"] == "envoye"
    (notification,) = notifications(terrain.db, Evenement.DEVIS_ENVOYE)
    assert (notification.traitee_le, notification.echecs) == (None, 1)
    assert recus(courriel, terrain.cliente) == []

    bilan = service.envoyer_les_notifications(terrain.db, lambda: courriel)

    assert bilan.traites >= 1 and bilan.echecs == 0
    assert len(recus(courriel, terrain.cliente)) == 1
    (notification,) = notifications(terrain.db, Evenement.DEVIS_ENVOYE)
    assert notification.issue == Issue.ENVOYEE
    # Une seconde passe ne renvoie rien.
    service.envoyer_les_notifications(terrain.db, lambda: courriel)
    assert len(recus(courriel, terrain.cliente)) == 1


def test_un_dossier_qui_a_avance_n_envoie_plus_rien(
    terrain: DossierTerrain, courriel, panne, creer_demande
) -> None:
    with panne:
        demande = creer_demande(terrain.cliente)
    url = f"/api/v1/demandes/{demande['id']}/prendre-en-charge"
    assert terrain.http.post(url, headers=terrain.operateur.headers).status_code == 200
    avant = len(courriel.messages)

    service.envoyer_les_notifications(terrain.db, lambda: courriel)

    assert len(courriel.messages) == avant
    issues = {
        str(n.demande_id): n.issue for n in notifications(terrain.db, Evenement.NOUVELLE_DEMANDE)
    }
    assert issues[demande["id"]] == Issue.SANS_OBJET


def test_apres_trop_d_echecs_la_notification_est_abandonnee(terrain: DossierTerrain, panne) -> None:
    with panne:
        terrain.avec_devis()

    for _ in range(service.ECHECS_MAX):
        service.envoyer_les_notifications(terrain.db, CourrielEnPanne)

    (notification,) = notifications(terrain.db, Evenement.DEVIS_ENVOYE)
    assert (notification.issue, notification.echecs) == (Issue.ABANDONNEE, service.ECHECS_MAX)


def test_personne_de_joignable(terrain: DossierTerrain, courriel, panne) -> None:
    """Compte désactivé, ou ancien compte sans vraie adresse : rien ne part."""
    with panne:
        terrain.avec_devis()
    terrain.db.execute(
        update(Utilisateur)
        .where(Utilisateur.id == terrain.cliente.utilisateur.id)
        .values(email="a-renseigner-2250700000001@barachap.invalid")
    )
    terrain.db.commit()

    service.envoyer_les_notifications(terrain.db, lambda: courriel)

    assert not [d for d, _ in courriel.messages if d.endswith(".invalid")]
    (notification,) = notifications(terrain.db, Evenement.DEVIS_ENVOYE)
    assert notification.issue == Issue.SANS_DESTINATAIRE


def test_aucun_lien_dans_les_notifications(terrain: DossierTerrain, courriel) -> None:
    terrain.preuves_envoyees()

    assert len(courriel.messages) >= 4
    for _, texte in courriel.messages:
        assert "http" not in texte and "www." not in texte
