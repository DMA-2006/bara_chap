"""Remplit une base VIDE avec des dossiers inventés, à tous les stades.

Les comptes sont écrits dans la base (pas de code à saisir cent fois) ; tout le reste passe
par les routes de l'API, qui appliquent donc leurs règles comme en vrai.

    python -m simulation.charger --demandes 60

Refuse de tourner en production ou sur une base qui a déjà des comptes.
"""

import argparse
import json
import os
import random
import sys
import uuid
from datetime import timedelta
from io import BytesIO
from pathlib import Path

import httpx
from PIL import Image, ImageDraw
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (enregistre toutes les tables)
from app.core.config import get_settings
from app.core.database import get_engine
from app.core.horloge import maintenant
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes.models import Role, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.comptes.service import ajouter_entreprise
from app.modules.referentiel import CENTRES, Commune
from app.modules.reparateurs.models import Reparateur, StatutReparateur

SORTIE = Path(os.environ.get("FICHIER_COMPTES", "/donnees/sorties/comptes.json"))

PRENOMS = ("Awa", "Koffi", "Mariam", "Yao", "Fatou", "Ibrahim", "Aya", "Serge", "Adjoua", "Moussa")
NOMS = ("Koné", "Traoré", "Kouassi", "Bamba", "N'Guessan", "Ouattara", "Diallo", "Yapo")
COMMUNES = ("cocody", "yopougon", "marcory", "plateau", "treichville", "koumassi", "abobo")
METIERS = ("climatisation", "plomberie", "electricite")
PANNES = {
    "climatisation": ("La climatisation ne refroidit plus", "Le climatiseur coule dans le bureau"),
    "plomberie": ("Fuite sous l'évier", "Chasse d'eau qui coule sans arrêt"),
    "electricite": ("Le disjoncteur saute", "Plusieurs prises ne fonctionnent plus"),
}
# Profil public des prestataires (annuaire).
PRESENTATIONS = {
    "climatisation": "Installation, entretien et recharge de climatiseurs, bureaux et maisons.",
    "plomberie": "Fuites, chauffe-eau, sanitaires : dépannage rapide et travail propre.",
    "electricite": "Tableaux, prises, éclairage et mises aux normes, avec garantie.",
}
HORAIRES = [
    {"jour": j, "debut": "08:00", "fin": "18:00"} for j in ("lun", "mar", "mer", "jeu", "ven")
] + [{"jour": "sam", "debut": "08:00", "fin": "13:00"}]
# Chaque étape reprend les précédentes ; les dossiers se répartissent entre elles.
ETAPES = (
    "nouvelle",
    "qualification",
    "visite",
    "devis_envoye",
    "devis_refuse",
    "acceptee",
    "affectee",
    "en_cours",
    "preuves",
    "validee",
    "cloturee",
    "annulee",
    "litige",
    "garantie",
)


def image(texte: str) -> bytes:
    """Une vraie image, marquée comme fictive."""
    toile = Image.new("RGB", (480, 360), tuple(random.randint(40, 200) for _ in range(3)))
    ImageDraw.Draw(toile).text((20, 20), f"SIMULATION - {texte}", fill="white")
    sortie = BytesIO()
    toile.save(sortie, "JPEG")
    return sortie.getvalue()


def pres_de(commune: str, ecart: float = 0.012) -> tuple[float, float]:
    """Un point au hasard à un ou deux kilomètres du centre de la commune."""
    centre = CENTRES[Commune(commune)]
    return (
        round(centre.latitude + random.uniform(-ecart, ecart), 5),
        round(centre.longitude + random.uniform(-ecart, ecart), 5),
    )


def nom_au_hasard() -> str:
    return f"{random.choice(PRENOMS)} {random.choice(NOMS)}"


class Compte:
    def __init__(self, utilisateur: Utilisateur, jeton: str, metier: str | None = None) -> None:
        self.id = str(utilisateur.id)
        self.nom = utilisateur.nom
        self.email = utilisateur.email
        self.telephone = utilisateur.telephone
        self.jeton = jeton
        self.metier = metier
        self.demandes: list[str] = []


class Simulation:
    def __init__(self, http: httpx.Client) -> None:
        self.http = http
        self.reference = 0
        self.creneaux = 0

    # Comptes, directement dans la base

    def creer_comptes(self, db: Session, clients: int) -> None:
        def utilisateur(role: Role, rang: int, nom: str | None = None) -> Utilisateur:
            prefixe = {Role.ADMIN: 1, Role.OPERATEUR: 2, Role.CLIENT: 3, Role.REPARATEUR: 4}[role]
            nouveau = Utilisateur(
                # « .invalid » n'existe jamais : aucun e-mail ne part vers une vraie boîte.
                email=f"{role.value}{rang:02d}@simulation.invalid",
                telephone=f"+22507{prefixe}{rang:07d}",
                nom=nom or nom_au_hasard(),
                role=role,
            )
            db.add(nouveau)
            db.flush()
            return nouveau

        def compte(u: Utilisateur, metier: str | None = None) -> Compte:
            return Compte(u, ouvrir_session(db, u.id), metier)

        self.admin = compte(utilisateur(Role.ADMIN, 1, "Admin Simulation"))
        self.operateur = compte(utilisateur(Role.OPERATEUR, 1, "Opérateur Simulation"))

        self.clients = []
        for rang in range(1, clients + 1):
            client = utilisateur(Role.CLIENT, rang)
            ajouter_entreprise(
                db,
                client,
                EntrepriseCreation(
                    nom=f"Boutique fictive {rang}",
                    commune=random.choice(COMMUNES),
                    adresse=f"Rue inventée {rang}",
                    contact_facturation=f"compta{rang}@exemple.ci",
                ),
            )
            self.clients.append(compte(client))

        self.reparateurs, self.candidats = [], []
        for rang in range(1, 13):
            fiche_utilisateur = utilisateur(Role.REPARATEUR, rang)
            metier = METIERS[rang % len(METIERS)]
            communes = random.sample(COMMUNES, 3)
            fiche = Reparateur(
                utilisateur=fiche_utilisateur,
                metiers=[metier],
                communes=communes,
                numero_paiement=fiche_utilisateur.telephone,
                description=PRESENTATIONS[metier],
                horaires=HORAIRES,
                disponible=rang % 4 != 0,
            )
            # Les deux tiers ont donné leur position (atelier) ; les autres sont placés au
            # centre de leur première commune par l'annuaire.
            if rang % 3:
                fiche.latitude, fiche.longitude = pres_de(communes[0])
                fiche.position_precision_m = random.choice((8, 15, 30))
                fiche.position_maj_le = maintenant()
            # Les trois derniers sont des candidats : leur dossier reste à examiner.
            if rang <= 9:
                fiche.statut = StatutReparateur.VALIDE
                fiche.contrat_signe_le = fiche.identite_verifiee_le = maintenant().date()
                self.reparateurs.append(compte(fiche_utilisateur, metier))
            else:
                fiche.statut = StatutReparateur.EN_ATTENTE
                fiche.inscrit_le = fiche.derniere_action_le = maintenant()
                fiche.reference_nom = nom_au_hasard()
                fiche.reference_telephone = f"+225079{rang:07d}"
                self.candidats.append(compte(fiche_utilisateur, metier))
            db.add(fiche)
        db.commit()

    # Appels à l'API

    def appel(self, methode: str, chemin: str, compte: Compte, **options):
        reponse = self.http.request(
            methode,
            f"/api/v1{chemin}",
            headers={"Authorization": f"Bearer {compte.jeton}"},
            **options,
        )
        if not reponse.is_success:
            raise RuntimeError(f"{methode} {chemin} : {reponse.status_code} {reponse.text}")
        return reponse.json() if reponse.content else None

    def envoyer_image(self, methode: str, chemin: str, compte: Compte, **champs):
        return self.appel(
            methode,
            chemin,
            compte,
            data=champs,
            files={"fichier": ("photo.jpg", image(chemin.split("/")[-1]), "image/jpeg")},
        )

    def payer(self, demande: str, objet: str, montant: int, **champs) -> None:
        self.reference += 1
        corps = {
            "objet": objet,
            "montant": montant,
            "moyen": "wave",
            "reference_externe": f"SIM-{self.reference:06d}",
            **champs,
        }
        self.appel("POST", f"/demandes/{demande}/paiements", self.admin, json=corps)

    def creneau(self) -> dict:
        # Des créneaux qui ne se chevauchent pas.
        self.creneaux += 1
        debut = maintenant() + timedelta(hours=3 * self.creneaux)
        return {
            "creneau_debut": debut.isoformat(),
            "creneau_fin": (debut + timedelta(hours=2)).isoformat(),
        }

    def regler_le_diagnostic(self) -> None:
        # Sans ces deux montants, le serveur refuse de proposer un diagnostic. Valeurs d'essai.
        for cle, valeur in (
            ("diagnostic_prix_client", 5_000),
            ("diagnostic_part_reparateur", 3_000),
        ):
            self.appel("PUT", f"/admin/parametres/{cle}", self.admin, json={"valeur": valeur})

    # Les réparateurs et leurs documents

    def completer_les_reparateurs(self) -> None:
        for reparateur in self.reparateurs:
            self.envoyer_image("PUT", f"/admin/reparateurs/{reparateur.id}/photo", self.admin)
        for candidat in self.candidats:
            self.envoyer_image("PUT", "/moi/inscription/photo", candidat)
            self.envoyer_image("PUT", "/moi/inscription/piece-identite", candidat)
            self.envoyer_image(
                "POST",
                "/moi/inscription/preuves",
                candidat,
                cle_envoi=str(uuid.uuid4()),
                type="realisation",
            )
            self.appel("POST", "/moi/inscription/envoyer", candidat)

    # Un dossier, jusqu'à l'étape voulue

    def dossier(self, etape: str) -> None:
        client = random.choice(self.clients)
        metier = random.choice(METIERS)
        reparateur = random.choice([r for r in self.reparateurs if r.metier == metier])
        commune = random.choice(COMMUNES)
        demande = self.appel(
            "POST",
            "/demandes",
            client,
            json={
                "cle_envoi": str(uuid.uuid4()),
                "categorie": metier,
                "urgence": "normale",
                "description": random.choice(PANNES[metier]),
                "commune": commune,
            },
        )["id"]
        client.demandes.append(demande)
        base = f"/demandes/{demande}"
        if etape == "nouvelle":
            return

        self.appel("POST", f"{base}/prendre-en-charge", self.operateur)
        self.appel(
            "POST",
            f"{base}/messages",
            client,
            json={"cle_envoi": str(uuid.uuid4()), "contenu": "Quand pouvez-vous passer ?"},
        )
        if etape == "qualification":
            return

        offre = self.appel(
            "POST",
            f"{base}/offres",
            self.operateur,
            json={"reparateur_id": reparateur.id, "description": random.choice(PANNES[metier])},
        )["id"]
        latitude, longitude = pres_de(commune)
        lieu = {
            "adresse": "Immeuble fictif, 1er étage",
            "latitude": latitude,
            "longitude": longitude,
            "contact_nom": client.nom,
            "contact_telephone": client.telephone,
        }
        if etape == "visite":
            diagnostic = self.appel("POST", f"{base}/diagnostics", self.operateur)
            un = f"{base}/diagnostics/{diagnostic['id']}"
            self.appel("POST", f"{un}/accepter", client)
            self.appel("PUT", f"{base}/localisation", client, json=lieu)
            self.payer(demande, "acompte", diagnostic["prix_client"])
            self.appel(
                "POST",
                f"{un}/planifier",
                self.operateur,
                json={"reparateur_id": reparateur.id, **self.creneau()},
            )
            return

        main_oeuvre = random.randrange(15_000, 40_000, 500)
        materiaux = random.randrange(5_000, 30_000, 500)
        self.appel(
            "PUT",
            f"/moi/offres/{offre}/prix",
            reparateur,
            json={
                "prix_main_oeuvre": main_oeuvre,
                "prix_materiaux": materiaux,
                "delai_heures": 24,
            },
        )
        prix = (main_oeuvre + materiaux) * 18 // 10 // 1000 * 1000 + 1000
        devis = self.appel(
            "POST",
            f"{base}/devis",
            self.operateur,
            json={"offre_id": offre, "prix_client": prix},
        )
        if etape == "devis_envoye":
            return
        if etape == "devis_refuse":
            self.appel(
                "POST",
                f"{base}/devis/{devis['id']}/refuser",
                client,
                json={"motif": "Trop cher"},
            )
            return

        self.appel("POST", f"{base}/devis/{devis['id']}/accepter", client)
        self.payer(demande, "acompte", devis["acompte"])
        if etape == "annulee":
            self.appel("POST", f"{base}/annuler", client, json={"motif": "Plus besoin"})
            return
        if etape == "acceptee":
            return

        self.appel("PUT", f"{base}/localisation", client, json=lieu)
        mission = self.appel("POST", f"{base}/affecter", self.operateur, json=self.creneau())["id"]
        if etape == "affectee":
            return

        mienne = f"/moi/interventions/{mission}"

        def photo(phase: str) -> str:
            return self.envoyer_image(
                "POST",
                f"{mienne}/photos",
                reparateur,
                cle_envoi=str(uuid.uuid4()),
                phase=phase,
            )["id"]

        photo("avant")
        photo("avant")
        self.appel("POST", f"{mienne}/demarrer", reparateur)
        if etape == "en_cours":
            return
        photo("apres")
        photo("apres")
        self.appel("POST", f"{mienne}/terminer", reparateur)
        if etape == "preuves":
            return
        if etape == "litige":
            self.appel("POST", f"{base}/litige", client, json={"motif": "Le travail est à revoir"})
            return

        self.appel("POST", f"{base}/valider", client)
        if etape == "validee":
            return

        self.appel("POST", f"{base}/facture", self.admin)
        self.payer(demande, "solde", prix - devis["acompte"])
        recu = photo("justificatif")
        self.payer(
            demande, "materiaux", materiaux, reparateur_id=reparateur.id, justificatif_id=recu
        )
        self.payer(demande, "main_oeuvre", main_oeuvre, reparateur_id=reparateur.id)
        if etape == "garantie":
            self.appel(
                "POST", f"{base}/garantie", client, json={"description": "La panne est revenue"}
            )

    def enregistrer_les_comptes(self, fichier: Path) -> None:
        def decrire(compte: Compte) -> dict:
            return {
                "email": compte.email,
                "telephone": compte.telephone,
                "jeton": compte.jeton,
                "demandes": compte.demandes,
            }

        fichier.parent.mkdir(parents=True, exist_ok=True)
        fichier.write_text(
            json.dumps(
                {
                    "admin": decrire(self.admin),
                    "operateur": decrire(self.operateur),
                    "clients": [decrire(c) for c in self.clients],
                    "reparateurs": [decrire(r) for r in self.reparateurs],
                },
                ensure_ascii=False,
                indent=1,
            ),
            encoding="utf-8",
        )


def main() -> int:
    options = argparse.ArgumentParser(description="Charger les données de simulation")
    options.add_argument("--demandes", type=int, default=56, help="nombre de dossiers")
    options.add_argument("--clients", type=int, default=20)
    options.add_argument(
        "--graine", type=int, default=2026, help="mêmes données d'une fois à l'autre"
    )
    choix = options.parse_args()

    if get_settings().environment == "prod":
        print("Refusé : jamais de données inventées en production.", file=sys.stderr)
        return 1
    random.seed(choix.graine)
    adresse = os.environ.get("API_URL", "http://127.0.0.1:8001")
    with httpx.Client(base_url=adresse, timeout=60) as http:
        simulation = Simulation(http)
        with Session(get_engine(), expire_on_commit=False) as db:
            if db.scalar(select(func.count()).select_from(Utilisateur)):
                print("La base a déjà des comptes : rien n'est ajouté.")
                return 0
            simulation.creer_comptes(db, choix.clients)
        simulation.regler_le_diagnostic()
        simulation.completer_les_reparateurs()
        for rang in range(choix.demandes):
            simulation.dossier(ETAPES[rang % len(ETAPES)])
            if (rang + 1) % 10 == 0:
                print(f"{rang + 1} dossiers", flush=True)
        simulation.enregistrer_les_comptes(SORTIE)

    print(
        f"Chargé : {choix.demandes} dossiers, {choix.clients} clients, "
        f"{len(simulation.reparateurs)} réparateurs validés, "
        f"{len(simulation.candidats)} dossiers à examiner."
    )
    print(
        f"Se connecter : admin {simulation.admin.email}, "
        f"client {simulation.clients[0].email}, "
        f"réparateur {simulation.reparateurs[0].email}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
