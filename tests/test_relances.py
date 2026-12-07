"""Relances des factures impayées (RG11) : J+3 et J+7, par e-mail, aux heures ouvrées."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select, update

from app.core.errors import ErreurMetier
from app.modules.comptes.models import Role, Utilisateur
from app.modules.factures import relances
from app.modules.factures.models import Facture, RelanceFacture
from tests.terrain import DossierTerrain


class Boite:
    def __init__(self, pannes: int = 0) -> None:
        # (destinataire, texte)
        self.messages: list[tuple[str, str]] = []
        self.sujets: list[str] = []
        self.pannes = pannes
        self.demandes = 0

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        if self.pannes:
            self.pannes -= 1
            raise ConnectionError("serveur SMTP injoignable")
        self.sujets.append(sujet)
        self.messages.append((destinataire, texte))

    def __call__(self) -> "Boite":
        """Sert aussi de fournisseur : on compte les fois où il est demandé."""
        self.demandes += 1
        return self


@pytest.fixture
def d(terrain: DossierTerrain) -> DossierTerrain:
    """Un dossier facturé 60 000 F dont 36 000 F restent à payer."""
    terrain.facturee()
    # Sauf mention contraire, les tests se moquent de l'heure.
    ouvrir_jour_et_nuit(terrain)
    return terrain


def ouvrir_jour_et_nuit(d: DossierTerrain) -> None:
    d.regler("heure_ouverture", 0)
    d.regler("heure_fermeture", 24)
    d.regler("jours_ouvres_par_semaine", 7)


def la_facture(d: DossierTerrain) -> Facture:
    return d.db.scalars(select(Facture)).one()


def apres(d: DossierTerrain, jours: int, heures: int = 1) -> datetime:
    return la_facture(d).emise_le + timedelta(days=jours, hours=heures)


def envoyer(d: DossierTerrain, boite: Boite, jours: int, heures: int = 1):
    return relances.envoyer_les_relances(d.db, boite, apres(d, jours, heures))


def test_une_relance_a_j3_puis_une_a_j7(d: DossierTerrain) -> None:
    boite = Boite()

    assert envoyer(d, boite, 2, 23).traites == 0
    assert envoyer(d, boite, 3).traites == 1
    assert envoyer(d, boite, 3, 2).traites == 0
    assert envoyer(d, boite, 6, 23).traites == 0
    assert envoyer(d, boite, 7).traites == 1
    assert envoyer(d, boite, 12).traites == 0

    assert len(boite.messages) == 2
    destinataire, message = boite.messages[0]
    assert destinataire == d.cliente.utilisateur.email
    assert la_facture(d).numero in message
    assert la_facture(d).numero in boite.sujets[0]
    assert "36 000 F" in message


def test_rien_a_envoyer_ne_reclame_pas_le_fournisseur(d: DossierTerrain) -> None:
    boite = Boite()

    envoyer(d, boite, 1)

    assert boite.demandes == 0


def test_apres_une_longue_panne_une_seule_relance(d: DossierTerrain) -> None:
    boite = Boite()

    assert envoyer(d, boite, 9).traites == 1
    assert envoyer(d, boite, 10).traites == 0

    assert d.db.scalars(select(RelanceFacture.rang)).all() == [2]


def test_les_delais_se_reglent(d: DossierTerrain) -> None:
    d.regler("relance_1_jours", 1)
    boite = Boite()

    assert envoyer(d, boite, 1).traites == 1


def test_pas_de_relance_une_fois_payee(d: DossierTerrain) -> None:
    assert d.payer(36_000, objet="solde").status_code == 201

    assert envoyer(d, Boite(), 8).traites == 0


def test_le_montant_suit_les_paiements(d: DossierTerrain) -> None:
    d.payer(30_000, objet="solde")
    boite = Boite()

    envoyer(d, boite, 3)

    assert "6 000 F" in boite.messages[0][1]
    assert d.db.scalar(select(RelanceFacture.montant)) == 6_000


@pytest.mark.parametrize(
    ("moment", "envoyees"),
    [
        # Mars 2025 : le 3 est un lundi, le 9 un dimanche.
        (datetime(2025, 3, 3, 7, 59, tzinfo=UTC), 0),
        (datetime(2025, 3, 3, 8, 0, tzinfo=UTC), 1),
        (datetime(2025, 3, 3, 18, 0, tzinfo=UTC), 0),
        (datetime(2025, 3, 9, 10, 0, tzinfo=UTC), 0),
    ],
    ids=["trop tôt", "à l'ouverture", "le soir", "le dimanche"],
)
def test_seulement_aux_heures_ouvrees(terrain: DossierTerrain, moment, envoyees) -> None:
    terrain.facturee()
    # La semaine voulue, au moins trois jours après l'émission.
    emise = la_facture(terrain).emise_le
    semaines = (emise - moment).days // 7 + 2
    instant = moment + timedelta(weeks=semaines)
    boite = Boite()

    assert relances.envoyer_les_relances(terrain.db, boite, instant).traites == envoyees
    assert boite.demandes == envoyees


def test_un_courriel_rate_est_retente(d: DossierTerrain) -> None:
    boite = Boite(pannes=1)

    bilan = envoyer(d, boite, 3)

    assert (bilan.traites, bilan.echecs) == (0, 1)
    assert d.db.scalar(select(func.count()).select_from(RelanceFacture)) == 0
    assert envoyer(d, boite, 3, 2).traites == 1


def test_sans_fournisseur_rien_nest_marque_envoye(d: DossierTerrain) -> None:
    def indisponible():
        raise ErreurMetier(503, "courriel_indisponible", "Envoi d'e-mails indisponible")

    bilan = relances.envoyer_les_relances(d.db, indisponible, apres(d, 3))

    assert (bilan.traites, bilan.echecs) == (0, 1)
    assert d.db.scalar(select(func.count()).select_from(RelanceFacture)) == 0


@pytest.mark.parametrize(("minutes", "reprises"), [(1, 0), (11, 1)])
def test_une_relance_interrompue_est_reprise(d: DossierTerrain, minutes, reprises) -> None:
    boite = Boite()
    envoyer(d, boite, 3)
    # Comme si le programme s'était arrêté avant de confirmer l'envoi.
    d.db.execute(update(RelanceFacture).values(envoyee_le=None))
    d.db.commit()

    instant = apres(d, 3) + timedelta(minutes=minutes)

    assert relances.envoyer_les_relances(d.db, boite, instant).traites == reprises
    assert d.db.scalar(select(func.count()).select_from(RelanceFacture)) == 1


def test_un_compte_desactive_nest_pas_relance(d: DossierTerrain) -> None:
    d.db.execute(
        update(Utilisateur).where(Utilisateur.id == d.cliente.utilisateur.id).values(actif=False)
    )
    d.db.commit()
    boite = Boite()

    bilan = envoyer(d, boite, 3)

    assert (bilan.traites, bilan.echecs, boite.messages) == (0, 0, [])


@pytest.mark.parametrize(
    ("jours", "attendu"),
    [(3, "Sans paiement, demandes bloquées le "), (16, "Nouvelles demandes bloquées.")],
)
def test_le_message_annonce_le_blocage(d: DossierTerrain, jours, attendu) -> None:
    boite = Boite()

    envoyer(d, boite, jours)

    message = boite.messages[0][1]
    assert attendu in message
    if jours == 3:
        blocage = la_facture(d).emise_le + timedelta(days=15)
        assert f"{blocage:%d/%m}" in message


@pytest.mark.parametrize("blocage_passe", [False, True])
def test_le_message_tient_dans_la_base(blocage_passe) -> None:
    instant = datetime(2026, 12, 20, 10, tzinfo=UTC)
    facture = Facture(numero="F-2026-999999", echeance_le=instant)
    blocage = instant + timedelta(days=-1 if blocage_passe else 12)

    message = relances.rediger(facture, 2_000_000_000, blocage, instant)

    # La colonne `message` garde 320 caractères.
    assert len(message) <= 320


def test_ladministrateur_voit_les_relances(d: DossierTerrain, creer_compte) -> None:
    envoyer(d, Boite(), 3)

    def lire(compte, **params):
        return d.http.get("/api/v1/admin/relances", params=params, headers=compte.headers)

    [ligne] = lire(d.admin).json()
    assert (ligne["rang"], ligne["montant"], ligne["demande_id"]) == (1, 36_000, d.id)
    assert ligne["numero"] == la_facture(d).numero
    assert ligne["email"] == d.cliente.utilisateur.email
    assert ligne["envoyee_le"] is not None
    assert lire(d.admin, demande_id=str(uuid.uuid4())).json() == []
    assert lire(creer_compte(Role.CLIENT)).status_code == 403
