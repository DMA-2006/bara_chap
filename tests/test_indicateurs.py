"""Les dix indicateurs (section 11). Un mois de mars 2025 est posé en base, avec des
dates choisies, puis chaque valeur est calculée à la main dans les tests.
"""

import uuid
from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
from sqlalchemy import select, update

from app.modules.comptes.models import Role
from app.modules.demandes.models import Demande, JournalStatut, Statut
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.factures.models import Facture
from app.modules.garantie.models import RetourGarantie, StatutRetour
from app.modules.interventions.models import Intervention, ModeValidation
from app.modules.offres.models import Offre, StatutOffre
from app.modules.reparateurs.models import Reparateur, StatutReparateur
from tests.terrain import DossierTerrain

MOIS = "2025-03"
CLES = [
    "demandes_recues",
    "acceptation_devis",
    "clients_fideles",
    "delai_devis",
    "delai_intervention",
    "sans_retour_garantie",
    "dossiers_en_litige",
    "reparateurs_actifs",
    "marge_moyenne",
    "delai_encaissement",
]


def le(jour: int, heure: int = 10, minute: int = 0, mois: int = 3) -> datetime:
    """Le 3 mars 2025 est un lundi."""
    return datetime(2025, mois, jour, heure, minute, tzinfo=UTC)


class Monde:
    """Écrit directement des dossiers datés."""

    def __init__(self, client, db, creer_compte, creer_reparateur_valide, creer_demande) -> None:
        self.http, self.db = client, db
        self.creer_compte, self.creer_demande = creer_compte, creer_demande
        self.admin = creer_compte(Role.ADMIN)
        self.cliente = creer_compte(Role.CLIENT)
        self.creer_reparateur = creer_reparateur_valide
        self.reparateur = creer_reparateur_valide()
        self.rang = count(1)

    def demande(
        self,
        cree_le: datetime,
        statut: Statut = Statut.NOUVELLE,
        compte=None,
        passages: dict[Statut, datetime] | None = None,
    ) -> uuid.UUID:
        creee = self.creer_demande(compte or self.cliente)
        demande_id = uuid.UUID(creee["id"])
        self.db.execute(
            update(Demande).where(Demande.id == demande_id).values(cree_le=cree_le, statut=statut)
        )
        for nouveau, instant in (passages or {}).items():
            self.db.add(
                JournalStatut(demande_id=demande_id, nouveau_statut=nouveau, cree_le=instant)
            )
        self.db.commit()
        return demande_id

    def offre(self, demande_id: uuid.UUID, reparateur=None) -> Offre:
        reparateur = reparateur or self.reparateur
        offre = self.db.scalar(
            select(Offre).where(
                Offre.demande_id == demande_id,
                Offre.reparateur_id == reparateur.utilisateur.id,
            )
        )
        if offre is None:
            offre = Offre(
                demande_id=demande_id,
                reparateur_id=reparateur.utilisateur.id,
                description="Fuite",
                prix_main_oeuvre=30_000,
                prix_materiaux=12_000,
                delai_heures=24,
                statut=StatutOffre.PROPOSEE,
                sollicitee_par=self.admin.utilisateur.id,
                pieces=[],
            )
            self.db.add(offre)
            self.db.flush()
        return offre

    def devis(self, demande_id, envoye_le: datetime, statut: StatutDevis, **champs) -> None:
        valeurs = {
            "demande_id": demande_id,
            "offre_id": self.offre(demande_id).id,
            "statut": statut,
            "prix_client": 60_000,
            "acompte": 24_000,
            "cout_main_oeuvre": 30_000,
            "cout_materiaux": 12_000,
            "frais": 1_800,
            "cree_par": self.admin.utilisateur.id,
            "cree_le": envoye_le,
            "expire_le": envoye_le + timedelta(hours=48),
            **champs,
        }
        self.db.add(Devis(**valeurs))
        self.db.commit()

    def intervention(self, demande_id, reparateur=None, **champs) -> Intervention:
        reparateur = reparateur or self.reparateur
        offre = self.offre(demande_id, reparateur)
        debut = champs.get("debut_le") or le(3)
        valeurs = {
            "demande_id": demande_id,
            "reparateur_id": reparateur.utilisateur.id,
            "offre_id": offre.id,
            "cout_main_oeuvre": 30_000,
            "cout_materiaux": 12_000,
            "creneau_debut": debut,
            "creneau_fin": debut + timedelta(hours=2),
            "affectee_par": self.admin.utilisateur.id,
            **champs,
        }
        if valeurs.get("validee_le"):
            valeurs.setdefault("mode_validation", ModeValidation.CLIENT)
            valeurs.setdefault("fin_garantie_le", valeurs["validee_le"] + timedelta(days=30))
        intervention = Intervention(**valeurs)
        self.db.add(intervention)
        self.db.commit()
        return intervention

    def facture(self, demande_id, emise_le: datetime, payee_le: datetime | None) -> None:
        rang = next(self.rang)
        self.db.add(
            Facture(
                annee=2025,
                rang=rang,
                numero=f"F-2025-{rang:06d}",
                demande_id=demande_id,
                montant=60_000,
                client_nom="Maquis",
                client_adresse="Zone 4",
                client_contact="x",
                lignes=[],
                emise_par=self.admin.utilisateur.id,
                emise_le=emise_le,
                echeance_le=emise_le + timedelta(days=3),
                payee_le=payee_le,
            )
        )
        self.db.commit()

    def retour(self, intervention: Intervention, statut: StatutRetour) -> None:
        planifie = statut in (StatutRetour.PLANIFIE, StatutRetour.REALISE)
        self.db.add(
            RetourGarantie(
                demande_id=intervention.demande_id,
                intervention_id=intervention.id,
                statut=statut,
                description="La panne est revenue",
                signale_par=self.cliente.utilisateur.id,
                consigne="Revoir" if planifie else None,
                creneau_debut=le(20) if planifie else None,
                creneau_fin=le(20, 12) if planifie else None,
            )
        )
        self.db.commit()

    def lire(self, mois: str | None = MOIS) -> dict[str, dict]:
        params = {"mois": mois} if mois else {}
        reponse = self.http.get(
            "/api/v1/admin/indicateurs", params=params, headers=self.admin.headers
        )
        assert reponse.status_code == 200, reponse.text
        return {ligne["cle"]: ligne for ligne in reponse.json()["indicateurs"]}


@pytest.fixture
def monde(client, db_session, creer_compte, creer_reparateur_valide, creer_demande) -> Monde:
    return Monde(client, db_session, creer_compte, creer_reparateur_valide, creer_demande)


def resume(ligne: dict, *champs: str) -> tuple:
    return tuple(ligne[champ] for champ in champs or ("valeur", "base", "atteint"))


def test_un_mois_sans_activite(monde: Monde) -> None:
    lignes = monde.lire("2024-01")

    assert list(lignes) == CLES
    for cle, ligne in lignes.items():
        compte = cle in ("demandes_recues", "reparateurs_actifs")
        assert resume(ligne, "valeur", "atteint") == ((0, False) if compte else (None, None))
        assert ligne["provisoire"] is False


def test_les_cibles_du_cahier_des_charges(monde: Monde) -> None:
    lignes = monde.lire()

    assert [(ligne["cible"], ligne["sens"]) for ligne in lignes.values()] == [
        (60, "au_moins"),
        (400, "au_moins"),
        (300, "au_moins"),
        (30, "moins_de"),
        (24, "moins_de"),
        (900, "plus_de"),
        (50, "moins_de"),
        (15, "au_moins"),
        (250, "au_moins"),
        (5, "au_plus"),
    ]


def test_demandes_du_mois_seulement(monde: Monde) -> None:
    monde.demande(le(28, 23, 59, mois=2))
    monde.demande(le(1, 0))
    monde.demande(le(31, 23, 59))
    monde.demande(le(1, 0, mois=4))

    assert resume(monde.lire()["demandes_recues"]) == (2, 2, False)

    reponse = monde.http.put(
        "/api/v1/admin/parametres/cible_demandes_par_mois",
        json={"valeur": 2},
        headers=monde.admin.headers,
    )
    assert reponse.status_code == 200
    assert monde.lire()["demandes_recues"]["atteint"] is True


def test_devis_acceptes_sur_devis_envoyes(monde: Monde) -> None:
    cas = [
        (StatutDevis.ACCEPTE, {"repondu_le": le(4)}),
        # Accepté, puis la demande a été annulée : le client avait dit oui.
        (StatutDevis.ANNULE, {"repondu_le": le(4)}),
        (StatutDevis.REFUSE, {"repondu_le": le(4)}),
        (StatutDevis.EXPIRE, {}),
        # Annulé sans réponse.
        (StatutDevis.ANNULE, {}),
        # Retiré pour être corrigé : il ne compte pas.
        (StatutDevis.RETIRE, {}),
    ]
    for statut, champs in cas:
        monde.devis(monde.demande(le(3)), le(3), statut, **champs)
    # Ni les devis complémentaires, ni ceux d'un autre mois.
    dossier = monde.demande(le(3))
    monde.devis(dossier, le(3), StatutDevis.ACCEPTE, type=TypeDevis.COMPLEMENTAIRE, objet="En plus")
    monde.devis(monde.demande(le(3)), le(3, mois=4), StatutDevis.ACCEPTE)

    assert resume(monde.lire()["acceptation_devis"]) == (400, 5, True)


def test_un_devis_sans_reponse_attend(monde: Monde) -> None:
    demain = datetime.now(UTC) + timedelta(days=1)
    monde.devis(monde.demande(le(3)), le(3), StatutDevis.ENVOYE, expire_le=demain)
    monde.devis(monde.demande(le(3)), le(3), StatutDevis.ENVOYE)  # expiré
    monde.devis(monde.demande(le(3)), le(3), StatutDevis.ACCEPTE, repondu_le=le(4))

    ligne = monde.lire()["acceptation_devis"]

    assert resume(ligne, "valeur", "base", "en_attente", "provisoire") == (500, 2, 1, True)


def test_clients_qui_refont_une_demande(monde: Monde) -> None:
    fidele, tardif, unique = (monde.creer_compte(Role.CLIENT) for _ in range(3))
    monde.demande(le(3), compte=fidele)
    monde.demande(le(3) + timedelta(days=60), compte=fidele)
    monde.demande(le(3), compte=tardif)
    monde.demande(le(3) + timedelta(days=60, minutes=1), compte=tardif)
    monde.demande(le(3), compte=unique)
    # Sa première demande est d'avril : il n'est pas de ce mois.
    autre = monde.creer_compte(Role.CLIENT)
    monde.demande(le(2, mois=4), compte=autre)
    monde.demande(le(3, mois=4), compte=autre)

    ligne = monde.lire()["clients_fideles"]

    assert resume(ligne) == (333, 3, True)
    assert ligne["provisoire"] is False


def test_delai_median_du_devis_en_heures_ouvrees(monde: Monde) -> None:
    def devis_envoye(recue: datetime, envoi: datetime) -> None:
        monde.demande(recue, Statut.DEVIS_ENVOYE, passages={Statut.DEVIS_ENVOYE: envoi})

    devis_envoye(le(3, 7), le(3, 8, 20))  # 20 minutes : la nuit ne compte pas
    devis_envoye(le(8, 17, 50), le(10, 8, 30))  # 40 : ni le dimanche
    devis_envoye(le(4, 10), le(4, 10, 25))  # 25
    monde.demande(le(5), Statut.EN_QUALIFICATION)
    monde.demande(le(5), Statut.ANNULEE)

    ligne = monde.lire()["delai_devis"]

    assert resume(ligne, "valeur", "base", "en_attente", "atteint") == (25, 3, 1, True)


def test_un_devis_renvoye_compte_au_premier_envoi(monde: Monde) -> None:
    dossier = monde.demande(le(3, 10), passages={Statut.DEVIS_ENVOYE: le(3, 10, 45)})
    monde.db.add(
        JournalStatut(demande_id=dossier, nouveau_statut=Statut.DEVIS_ENVOYE, cree_le=le(4))
    )
    monde.db.commit()

    assert resume(monde.lire()["delai_devis"]) == (45, 1, False)


def test_delai_median_entre_accord_et_intervention(monde: Monde) -> None:
    for heures in (10, 30):
        monde.demande(
            le(3),
            Statut.EN_COURS,
            passages={
                Statut.ACCEPTEE: le(3),
                Statut.EN_COURS: le(3) + timedelta(hours=heures),
            },
        )
    monde.demande(le(3), Statut.AFFECTEE, passages={Statut.ACCEPTEE: le(3)})
    monde.demande(le(3), Statut.ANNULEE, passages={Statut.ACCEPTEE: le(3)})

    ligne = monde.lire()["delai_intervention"]

    assert resume(ligne, "valeur", "base", "en_attente", "atteint") == (20, 2, 1, True)


def test_interventions_sans_retour_sous_garantie(monde: Monde) -> None:
    interventions = [
        monde.intervention(monde.demande(le(3), Statut.CLOTUREE), validee_le=le(10))
        for _ in range(4)
    ]
    monde.retour(interventions[0], StatutRetour.REALISE)
    # La panne n'était pas couverte : ce n'est pas un retour.
    monde.retour(interventions[1], StatutRetour.REFUSE)

    ligne = monde.lire()["sans_retour_garantie"]

    assert resume(ligne) == (750, 4, False)
    assert ligne["provisoire"] is False


def test_dossiers_passes_en_litige(monde: Monde) -> None:
    for rang in range(4):
        passages = {Statut.AFFECTEE: le(3)}
        if rang == 0:
            passages[Statut.EN_LITIGE] = le(5, mois=4)
        monde.demande(le(3), Statut.CLOTUREE, passages=passages)
    monde.demande(le(3), Statut.NOUVELLE)  # jamais affecté : hors du calcul

    ligne = monde.lire()["dossiers_en_litige"]

    assert resume(ligne) == (250, 4, False)
    assert ligne["provisoire"] is False
    monde.demande(le(3), Statut.EN_COURS, passages={Statut.AFFECTEE: le(3)})
    assert monde.lire()["dossiers_en_litige"]["provisoire"] is True


def test_reparateurs_valides_ayant_fait_une_mission(monde: Monde) -> None:
    actif, suspendu, remplace, attend = (monde.creer_reparateur() for _ in range(4))
    for _ in range(2):
        monde.intervention(monde.demande(le(3)), actif, debut_le=le(3))
    monde.intervention(monde.demande(le(3)), suspendu, debut_le=le(3))
    monde.intervention(
        monde.demande(le(3)),
        remplace,
        debut_le=le(3),
        annulee_le=le(4),
        annulation_motif="Absent",
    )
    monde.intervention(monde.demande(le(3)), attend)  # pas encore commencée
    monde.db.execute(
        update(Reparateur)
        .where(Reparateur.utilisateur_id == suspendu.utilisateur.id)
        .values(statut=StatutReparateur.SUSPENDU)
    )
    monde.db.commit()

    assert resume(monde.lire()["reparateurs_actifs"]) == (1, 1, False)


def test_delai_moyen_dencaissement(monde: Monde) -> None:
    # Les demandes d'abord : une facture impayée en bloquerait de nouvelles (RG11).
    dossiers = [monde.demande(le(3)) for _ in range(4)]
    monde.facture(dossiers[0], le(10), le(12))
    monde.facture(dossiers[1], le(10), le(18))
    monde.facture(dossiers[2], le(31), None)
    monde.facture(dossiers[3], le(1, mois=4), le(30, mois=4))

    ligne = monde.lire()["delai_encaissement"]

    assert resume(ligne, "valeur", "base", "en_attente", "atteint") == (5, 2, 1, True)
    assert ligne["provisoire"] is True


def test_marge_et_encaissement_dun_dossier_reel(terrain: DossierTerrain) -> None:
    """L'exemple du cahier des charges : 16 200 F de marge sur 60 000 F, soit 27 %."""
    terrain.accord()
    terrain.payer(24_000, frais=720)
    terrain.donner_photo(terrain.premier)
    terrain.localiser()
    intervention = terrain.affecter().json()["id"]
    terrain.photos(intervention, "avant")
    terrain.agir(intervention, "demarrer")
    terrain.photos(intervention, "apres")
    terrain.agir(intervention, "terminer")
    terrain.valider()
    terrain.facturer()
    assert terrain.payer(36_000, objet="solde", frais=1_080).status_code == 201

    reponse = terrain.http.get("/api/v1/admin/indicateurs", headers=terrain.admin.headers)

    tableau = reponse.json()
    assert tableau["mois"] == f"{datetime.now(UTC):%Y-%m}"
    assert tableau["mois_en_cours"] is True
    lignes = {ligne["cle"]: ligne for ligne in tableau["indicateurs"]}
    marge = lignes["marge_moyenne"]
    assert resume(marge, "valeur", "base", "montant_moyen", "atteint") == (270, 1, 16_200, True)
    assert resume(lignes["delai_encaissement"]) == (0, 1, True)
    for cle in ("demandes_recues", "reparateurs_actifs"):
        assert lignes[cle]["valeur"] == 1
    assert lignes["acceptation_devis"]["valeur"] == 1000
    assert lignes["dossiers_en_litige"]["valeur"] == 0
    assert lignes["sans_retour_garantie"]["valeur"] == 1000
    assert lignes["delai_intervention"]["base"] == lignes["delai_devis"]["base"] == 1
    assert all(ligne["provisoire"] for ligne in lignes.values())


@pytest.mark.parametrize("mois", ["2025-13", "2025-00", "25-03", "mars", "1999-01"])
def test_mois_mal_ecrit(monde: Monde, mois) -> None:
    reponse = monde.http.get(
        "/api/v1/admin/indicateurs", params={"mois": mois}, headers=monde.admin.headers
    )

    assert reponse.status_code == 422


def test_le_mois_de_decembre(monde: Monde) -> None:
    monde.demande(datetime(2025, 12, 31, 23, tzinfo=UTC))

    assert monde.lire("2025-12")["demandes_recues"]["valeur"] == 1
