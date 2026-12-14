"""Tableaux de bord : client, prestataire, équipe."""

from datetime import UTC, datetime

from app.core.horloge import maintenant
from app.modules.activite import service
from app.modules.comptes.models import Role
from app.modules.reparateurs.models import Reparateur, StatutReparateur

MOI = "/api/v1/moi/activite"
EQUIPE = "/api/v1/admin/activite"


def _mois_courant() -> str:
    return maintenant().strftime("%Y-%m")


def _lire(client, compte, url: str = MOI) -> dict:
    reponse = client.get(url, headers=compte.headers)
    assert reponse.status_code == 200, reponse.text
    return reponse.json()


def test_six_mois_jusqu_au_mois_en_cours(monkeypatch) -> None:
    monkeypatch.setattr(service, "maintenant", lambda: datetime(2027, 2, 14, 9, tzinfo=UTC))

    mois, debut = service.derniers_mois()

    assert mois == ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]
    assert debut == datetime(2026, 9, 1, tzinfo=UTC)


def test_client_ses_demandes(client, creer_compte, creer_demande) -> None:
    cliente = creer_compte(Role.CLIENT)
    creer_demande(cliente)
    creer_demande(cliente)
    creer_demande(creer_compte(Role.CLIENT))

    activite = _lire(client, cliente)

    assert activite["prestataire"] is None
    vue = activite["client"]
    assert len(vue["series"]) == 6
    assert vue["series"][-1] == {"mois": _mois_courant(), "demandes": 2, "depenses": 0}
    assert all(m["demandes"] == 0 for m in vue["series"][:-1])
    assert vue["demandes_en_cours"] == 2
    assert vue["demandes_terminees"] == 0
    assert vue["depenses_total"] == 0


def test_personnel_ni_client_ni_prestataire(client, creer_compte) -> None:
    for role in (Role.ADMIN, Role.OPERATEUR):
        assert _lire(client, creer_compte(role)) == {"client": None, "prestataire": None}


def test_prestataire_sans_mission(client, creer_compte) -> None:
    activite = _lire(client, creer_compte(Role.REPARATEUR))

    assert activite["client"] is None
    vue = activite["prestataire"]
    assert [m["missions"] for m in vue["series"]] == [0] * 6
    assert vue["missions_en_cours"] == vue["missions_terminees"] == vue["gains_total"] == 0
    assert vue["note"] is None


def test_un_compte_client_et_prestataire_voit_les_deux(client, creer_compte, db_session) -> None:
    cliente = creer_compte(Role.CLIENT)
    db_session.add(
        Reparateur(
            utilisateur=cliente.utilisateur,
            metiers=["peinture"],
            communes=["cocody"],
            numero_paiement=cliente.utilisateur.telephone,
        )
    )
    db_session.commit()

    activite = _lire(client, cliente)

    assert activite["client"] is not None
    assert activite["prestataire"] is not None


def test_dossier_complet_compte_pour_chacun(client, terrain) -> None:
    equipe_avant = _lire(client, terrain.admin, EQUIPE)["series"][-1]

    terrain.validee()

    mois = _mois_courant()
    cote_client = _lire(client, terrain.cliente)["client"]
    assert cote_client["series"][-1] == {"mois": mois, "demandes": 1, "depenses": 60_000}
    assert cote_client["demandes_terminees"] == 1
    assert cote_client["demandes_en_cours"] == 0
    assert cote_client["depenses_total"] == 60_000

    cote_prestataire = _lire(client, terrain.premier)["prestataire"]
    # Main-d'œuvre de l'offre du dossier de test.
    assert cote_prestataire["series"][-1] == {"mois": mois, "missions": 1, "gains": 30_000}
    assert cote_prestataire["missions_terminees"] == 1
    assert cote_prestataire["missions_en_cours"] == 0
    assert cote_prestataire["gains_total"] == 30_000
    assert _lire(client, terrain.second)["prestataire"]["missions_terminees"] == 0

    equipe = _lire(client, terrain.operateur, EQUIPE)["series"][-1]
    assert equipe["mois"] == mois
    assert equipe["interventions_terminees"] == equipe_avant["interventions_terminees"] + 1
    assert equipe["volume"] == equipe_avant["volume"] + 60_000


def test_mission_en_cours(client, terrain) -> None:
    terrain.en_cours()

    vue = _lire(client, terrain.premier)["prestataire"]

    assert vue["missions_en_cours"] == 1
    assert vue["missions_terminees"] == 0
    assert vue["series"][-1]["missions"] == 1
    assert vue["series"][-1]["gains"] == 0


def test_compteurs_de_l_equipe(client, creer_compte, creer_demande, db_session) -> None:
    admin = creer_compte(Role.ADMIN)
    avant = _lire(client, admin, EQUIPE)
    creer_demande(creer_compte(Role.CLIENT))
    candidat = creer_compte(Role.REPARATEUR)
    db_session.get(Reparateur, candidat.utilisateur.id).statut = StatutReparateur.A_EXAMINER
    db_session.commit()

    apres = _lire(client, admin, EQUIPE)

    assert len(apres["series"]) == 6
    assert apres["demandes_a_traiter"] == avant["demandes_a_traiter"] + 1
    assert apres["prestataires_a_examiner"] == avant["prestataires_a_examiner"] + 1
    assert apres["series"][-1]["demandes_creees"] == avant["series"][-1]["demandes_creees"] + 1
