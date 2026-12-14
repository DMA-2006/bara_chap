"""Rien ne passe d'un côté à l'autre (RG7) : ni prix, ni lieu avant l'affectation, ni
paiements, factures ou reçus.

Un dossier est joué avec des montants tous différents. À chaque étape, toutes les routes
de lecture de l'application sont appelées par la cliente et par chaque réparateur, et
leurs réponses fouillées, avec celles de leurs propres actions.
"""

import re
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import update

from app.core.horloge import maintenant
from app.main import app
from app.modules.diagnostics.models import Diagnostic
from tests.prix import DossierPrix
from tests.terrain import DossierTerrain, creneau

# Prix du réparateur retenu, de son concurrent, et du devis.
PREMIER = (31_337, 12_721)
SECOND = (33_553, 14_143)
PRIX_CLIENT = 87_611

COUTS_PREMIER = {*PREMIER, sum(PREMIER)}  # 44 058
COUTS_SECOND = {*SECOND, sum(SECOND)}  # 47 696
PRIX_DU_CLIENT = {PRIX_CLIENT, 35_045}  # prix et acompte
# Calculs réservés au personnel : frais, marge et prix minimaux des deux offres.
CALCULS_INTERNES = {2628, 40_925, 57_219, 61_943}

# Morceaux de noms de champs qui ne doivent jamais apparaître.
# Décision produit (v2) : le téléphone d'un prestataire validé est public dans l'annuaire et
# sur son profil public (boutons Appeler / WhatsApp). Seules ces deux routes en sont exemptées ;
# partout ailleurs (intervention, devis, opportunités…) il reste interdit à la cliente.
ANNUAIRE = re.compile(r"^GET /api/v1/prestataires(/[0-9a-f-]+)?$")
# La position (arrondie) d'un prestataire est publique dans l'annuaire, et la sienne exacte lui
# est montrée sur son profil : « latitude » n'y désigne jamais le lieu d'une demande. Le lieu
# d'une demande, lui, est cherché par ses valeurs (voir nombres_secrets).
POSITIONS_DE_PRESTATAIRES = re.compile(
    r"^GET /api/v1/(prestataires(/[0-9a-f-]+)?|moi/prestataire)$"
)
CHAMPS_INTERDITS_CLIENT = ("cout", "marge", "frais", "offre", "main_oeuvre", "materiaux", "deroga")
CHAMPS_INTERDITS_REPARATEUR = (
    "prix_client",
    "acompte",
    "cout",
    "marge",
    "frais",
    "deroga",
    "minimum",
    "entreprise",
    "adresse",
    "latitude",
    "lien_carte",
    "contact",
)


def parcourir(valeur):
    """Toutes les valeurs d'une réponse JSON, et les noms des champs remplis."""
    if isinstance(valeur, dict):
        for cle, contenu in valeur.items():
            # Un champ vide (« entreprise » sur le compte d'un réparateur) ne révèle rien.
            if contenu is not None:
                yield "champ", cle
            yield from parcourir(contenu)
    elif isinstance(valeur, list):
        for contenu in valeur:
            yield from parcourir(contenu)
    else:
        yield "valeur", valeur


def montants_presents(reponse: dict | list, montants: set[int]) -> set[int]:
    trouves = set()
    for genre, valeur in parcourir(reponse):
        if genre != "valeur" or isinstance(valeur, bool):
            continue
        for montant in montants:
            # Un montant isolé dans un texte compte aussi ; pas un morceau d'identifiant.
            isole = rf"(?<![0-9a-f-]){montant}(?![0-9a-f-])"
            if valeur == montant or (isinstance(valeur, str) and re.search(isole, valeur)):
                trouves.add(montant)
    return trouves


def test_la_fouille_detecte_une_fuite() -> None:
    reponse = {"a": [{"b": 31_337}], "c": "environ 12721 F", "id": "9f31337a-44058"}

    assert montants_presents(reponse, COUTS_PREMIER) == {31_337, 12_721}


class Partie:
    def __init__(
        self, nom: str, compte, interdits: set[int], champs: tuple, attendus: set[int]
    ) -> None:
        self.nom = nom
        self.compte = compte
        self.interdits = interdits
        self.champs = champs
        self.attendus = attendus
        self.vus: set[int] = set()
        # Textes interdits, comme une adresse, et ceux effectivement reçus.
        self.secrets: set[str] = set()
        self.textes: set[str] = set()
        # Secrets volontairement publics dans l'annuaire, et là seulement : voir ANNUAIRE.
        self.publics_annuaire: set[str] = set()
        # Coordonnées exactes qui ne doivent jamais lui parvenir (lieu, position d'un autre).
        self.nombres_secrets: set[float] = set()

    def examiner(self, origine: str, reponse) -> None:
        if not reponse.headers.get("content-type", "").startswith("application/json"):
            return
        corps = reponse.json()
        fuites = montants_presents(corps, self.interdits)
        assert not fuites, f"{self.nom} voit {fuites} via {origine}"
        chaines = [v for genre, v in parcourir(corps) if genre == "valeur" and isinstance(v, str)]
        secrets = self.secrets - self.publics_annuaire if ANNUAIRE.match(origine) else self.secrets
        bavardages = {s for s in secrets for chaine in chaines if s in chaine}
        assert not bavardages, f"{self.nom} lit {bavardages} via {origine}"
        nombres = {v for genre, v in parcourir(corps) if genre == "valeur" and type(v) is float}
        coordonnees = nombres & self.nombres_secrets
        assert not coordonnees, f"{self.nom} lit les coordonnées {coordonnees} via {origine}"
        self.textes.update(chaines)
        if reponse.is_success:
            noms = {valeur for genre, valeur in parcourir(corps) if genre == "champ"}
            champs = self.champs
            if POSITIONS_DE_PRESTATAIRES.match(origine):
                champs = tuple(c for c in champs if c != "latitude")
            exposes = {n for n in noms for interdit in champs if interdit in n}
            assert not exposes, f"{self.nom} reçoit les champs {exposes} via {origine}"
        self.vus |= montants_presents(corps, self.attendus)


class Enquete:
    def __init__(self, d: DossierPrix, en_plus: set[int] = frozenset()) -> None:
        self.d = d
        self.troisieme = d.creer_reparateur()
        tout = COUTS_PREMIER | COUTS_SECOND | PRIX_DU_CLIENT | CALCULS_INTERNES | en_plus
        self.cliente = Partie(
            "la cliente",
            d.cliente,
            tout - PRIX_DU_CLIENT,
            CHAMPS_INTERDITS_CLIENT,
            PRIX_DU_CLIENT,
        )
        self.premier = Partie(
            "le réparateur retenu",
            d.premier,
            tout - set(PREMIER),
            CHAMPS_INTERDITS_REPARATEUR,
            set(PREMIER),
        )
        self.second = Partie(
            "le concurrent",
            d.second,
            tout - set(SECOND),
            CHAMPS_INTERDITS_REPARATEUR,
            set(SECOND),
        )
        self.renonce = Partie(
            "le réparateur qui renonce", self.troisieme, tout, CHAMPS_INTERDITS_REPARATEUR, set()
        )
        self.parties = (self.cliente, self.premier, self.second, self.renonce)
        self.lectures_reussies = 0
        self.variantes: dict[str, list[str]] = {}

    def tout_lire(self) -> None:
        """Appelle chaque route GET, avec tous les identifiants du dossier."""
        routes = [
            chemin for chemin, operations in app.openapi()["paths"].items() if "get" in operations
        ]
        for partie in self.parties:
            for chemin in routes:
                for url in self._urls(chemin):
                    reponse = self.d.http.get(url, headers=partie.compte.headers)
                    self.lectures_reussies += reponse.is_success
                    partie.examiner(f"GET {url}", reponse)

    def _urls(self, chemin: str) -> list[str]:
        # Une route avec un nouvel identifiant fait échouer ici : à ajouter au dossier.
        urls = [chemin]
        for nom in re.findall(r"{(\w+)}", chemin):
            urls = [
                url.replace(f"{{{nom}}}", valeur) for url in urls for valeur in self.variantes[nom]
            ]
        return urls


@pytest.fixture
def enquete(dossier_prix: DossierPrix) -> Enquete:
    return Enquete(dossier_prix)


@pytest.mark.parametrize("issue", ["accord", "refus", "expiration", "annulation"])
def test_aucun_prix_ne_traverse(enquete: Enquete, issue: str) -> None:
    d = enquete.d
    d.prendre_en_charge()
    piece = d.ajouter_photo()

    offres = {}
    for partie in (enquete.premier, enquete.second, enquete.renonce):
        reponse = d.consulter(partie.compte, piece_ids=[piece])
        offres[partie] = reponse.json()["id"]
    for partie, (main_oeuvre, materiaux) in (
        (enquete.premier, PREMIER),
        (enquete.second, SECOND),
    ):
        reponse = d.proposer(
            partie.compte, offres[partie], main_oeuvre=main_oeuvre, materiaux=materiaux
        )
        partie.examiner("envoi du prix", reponse)
    renoncement = d.http.post(
        f"/api/v1/moi/offres/{offres[enquete.renonce]}/decliner",
        headers=enquete.troisieme.headers,
    )
    enquete.renonce.examiner("renoncement", renoncement)
    # Des messages dans chaque fil, sans montant.
    for destinataire in (
        {},
        {"canal": "reparateur", "reparateur_id": str(d.premier.utilisateur.id)},
    ):
        corps = {"cle_envoi": str(uuid.uuid4()), "contenu": "Bonjour", **destinataire}
        d.http.post(f"{d.base}/messages", json=corps, headers=d.operateur.headers)

    enquete.variantes = {
        "demande_id": [d.id],
        "offre_id": list(offres.values()),
        "reparateur_id": [str(p.compte.utilisateur.id) for p in (enquete.premier, enquete.second)],
        "utilisateur_id": [str(d.cliente.utilisateur.id)],
        "entreprise_id": [d.demande()["entreprise_id"]],
        "piece_id": [piece],
        "intervention_id": [str(uuid.uuid4())],
        "diagnostic_id": [str(uuid.uuid4())],
        "preuve_id": [str(uuid.uuid4())],
        # Annuaire : les trois prestataires du dossier, et une photo de réalisation inconnue.
        "prestataire_id": [str(p.compte.utilisateur.id) for p in enquete.parties[1:]],
        "photo_id": [str(uuid.uuid4())],
        "cle": ["marge_min_taux"],
    }
    enquete.tout_lire()  # consultation en cours

    devis = d.envoyer_devis(offres[enquete.premier], PRIX_CLIENT)
    assert devis.status_code == 201, devis.text
    devis_id = devis.json()["id"]
    assert (devis.json()["acompte"], devis.json()["frais"], devis.json()["marge"]) == (
        35_045,
        2628,
        40_925,
    )
    enquete.tout_lire()  # devis envoyé

    # Les réparateurs tentent encore d'agir : les refus ne disent rien non plus.
    for partie in (enquete.premier, enquete.second):
        reponse = d.proposer(partie.compte, offres[partie], main_oeuvre=1)
        partie.examiner("correction tardive", reponse)
        for action in ("accepter", "refuser"):
            partie.examiner(action, d.repondre(devis_id, action, partie.compte))

    if issue in ("accord", "refus"):
        action = "accepter" if issue == "accord" else "refuser"
        enquete.cliente.examiner(action, d.repondre(devis_id, action))
        contraire = "refuser" if issue == "accord" else "accepter"
        enquete.cliente.examiner(contraire, d.repondre(devis_id, contraire))
    elif issue == "expiration":
        d.faire_expirer(devis_id)
        enquete.cliente.examiner("accord tardif", d.repondre(devis_id, "accepter"))
    else:
        reponse = d.http.post(f"{d.base}/annuler", headers=d.cliente.headers)
        enquete.cliente.examiner("annulation", reponse)
    enquete.tout_lire()  # après la réponse

    # La fouille n'a pas tourné à vide : chacun a bien reçu ses propres montants.
    for partie in enquete.parties:
        assert partie.vus == partie.attendus, partie.nom
    assert enquete.lectures_reussies > 50


# Sur le terrain : complément du réparateur retenu, et frais réels de l'acompte.
COMPLEMENT = (7_411, 3_217)  # coût 10 628
PRIX_COMPLEMENT = 15_733
FRAIS_REELS = 811
# Frais estimés, marge et prix minimal du complément.
CALCULS_COMPLEMENT = {471, 4634, 13_803, FRAIS_REELS}

REFERENCE = "REF-ACOMPTE-SECRETE"
LIEU_SECRET = {
    "latitude": 5.31877,
    "longitude": -4.01299,
    "adresse": "Immeuble Confidentiel, porte 12",
    "contact_nom": "Madame Introuvable",
    "contact_telephone": "27 21 98 76 54",
}
TEXTES_DU_LIEU = {
    LIEU_SECRET["adresse"],
    LIEU_SECRET["contact_nom"],
    LIEU_SECRET["contact_telephone"],
    # Le lien contient la position.
    "https://www.google.com/maps/dir/?api=1&destination=5.318770%2C-4.012990",
}
COORDONNEES_DU_LIEU = (LIEU_SECRET["latitude"], LIEU_SECRET["longitude"])
# Position exacte du réparateur retenu : l'annuaire n'en montre qu'un arrondi.
ATELIER_DU_PREMIER = (5.3487654, -4.0712345)
# Champs que le réparateur affecté, et lui seul, a le droit de recevoir.
CHAMPS_DU_LIEU = ("entreprise", "adresse", "latitude", "lien_carte", "contact")


class EnqueteTerrain(Enquete):
    def __init__(self, d: DossierTerrain) -> None:
        super().__init__(d, set(COMPLEMENT) | {10_628, PRIX_COMPLEMENT} | CALCULS_COMPLEMENT)
        self.cliente.interdits -= {PRIX_COMPLEMENT}
        self.cliente.attendus = self.cliente.attendus | {PRIX_COMPLEMENT}
        # Une fois affecté, il suit ses paiements : le total de ses propres prix est à lui.
        self.premier.interdits -= {*COMPLEMENT, sum(PREMIER)}
        self.premier.attendus = self.premier.attendus | set(COMPLEMENT)
        for partie in (self.premier, self.second, self.renonce):
            partie.secrets = TEXTES_DU_LIEU | {REFERENCE}
            partie.nombres_secrets = set(COORDONNEES_DU_LIEU)
        # La cliente connaît son lieu, pas le téléphone ni l'adresse e-mail des réparateurs.
        reparateurs = (self.premier, self.second, self.renonce)
        self.cliente.secrets = {p.compte.utilisateur.telephone for p in reparateurs} | {
            p.compte.utilisateur.email for p in reparateurs
        }
        # Tous validés : leur téléphone figure dans l'annuaire (mais jamais leur adresse e-mail).
        self.cliente.publics_annuaire = {p.compte.utilisateur.telephone for p in reparateurs}

    def placer_le_premier(self) -> None:
        """Le réparateur retenu donne sa position exacte : personne d'autre ne la lit."""
        reponse = self.d.http.put(
            "/api/v1/moi/position",
            json=dict(zip(("latitude", "longitude"), ATELIER_DU_PREMIER, strict=True)),
            headers=self.premier.compte.headers,
        )
        assert reponse.status_code == 200, reponse.text
        for partie in (self.cliente, self.second, self.renonce):
            partie.nombres_secrets |= set(ATELIER_DU_PREMIER)

    def ouvrir_le_lieu(self) -> None:
        self.premier.secrets = {REFERENCE}
        self.premier.nombres_secrets = set()
        self.premier.champs = tuple(
            c for c in CHAMPS_INTERDITS_REPARATEUR if c not in CHAMPS_DU_LIEU
        )
        self.premier.textes = set()

    def refermer_le_lieu(self) -> None:
        self.premier.secrets = TEXTES_DU_LIEU | {REFERENCE}
        self.premier.nombres_secrets = set(COORDONNEES_DU_LIEU)
        self.premier.champs = CHAMPS_INTERDITS_REPARATEUR


@pytest.mark.parametrize("issue", ["validation", "remplacement"])
def test_rien_ne_traverse_sur_le_terrain(terrain: DossierTerrain, issue: str) -> None:
    enquete, d = EnqueteTerrain(terrain), terrain
    enquete.placer_le_premier()
    d.prendre_en_charge()
    offres = {}
    for partie in (enquete.premier, enquete.second, enquete.renonce):
        offres[partie] = d.consulter(partie.compte).json()["id"]
    for partie, (main_oeuvre, materiaux) in (
        (enquete.premier, PREMIER),
        (enquete.second, SECOND),
    ):
        d.proposer(partie.compte, offres[partie], main_oeuvre=main_oeuvre, materiaux=materiaux)
    devis_id = d.envoyer_devis(offres[enquete.premier], PRIX_CLIENT).json()["id"]
    d.repondre(devis_id, "accepter")
    enquete.cliente.examiner("localisation", d.localiser(**LIEU_SECRET))
    assert d.payer(35_045, REFERENCE, frais=FRAIS_REELS).status_code == 201
    d.donner_photo(d.premier)

    enquete.variantes = {
        "demande_id": [d.id],
        "offre_id": list(offres.values()),
        "reparateur_id": [str(p.compte.utilisateur.id) for p in (enquete.premier, enquete.second)],
        "utilisateur_id": [str(d.cliente.utilisateur.id)],
        "entreprise_id": [d.demande()["entreprise_id"]],
        "piece_id": [str(uuid.uuid4())],
        "intervention_id": [str(uuid.uuid4())],
        "diagnostic_id": [str(uuid.uuid4())],
        "preuve_id": [str(uuid.uuid4())],
        # Annuaire : les trois prestataires du dossier, et une photo de réalisation inconnue.
        "prestataire_id": [str(p.compte.utilisateur.id) for p in enquete.parties[1:]],
        "photo_id": [str(uuid.uuid4())],
        "cle": ["marge_min_taux"],
    }
    enquete.tout_lire()  # payé, pas encore affecté : le lieu reste caché à tous

    intervention_id = d.affecter().json()["id"]
    enquete.variantes["intervention_id"] = [intervention_id]
    enquete.ouvrir_le_lieu()
    enquete.tout_lire()
    assert TEXTES_DU_LIEU <= enquete.premier.textes

    if issue == "remplacement":
        assert d.desaffecter().status_code == 200
        enquete.refermer_le_lieu()
        enquete.tout_lire()
    else:
        pieces = d.photos(intervention_id, "avant")
        d.agir(intervention_id, "demarrer")
        reponse = d.complement(
            intervention_id, prix_main_oeuvre=COMPLEMENT[0], prix_materiaux=COMPLEMENT[1]
        )
        enquete.premier.examiner("complément", reponse)
        complement = reponse.json()["complements"][0]["offre_id"]
        enquete.variantes["offre_id"].append(complement)
        envoi = d.envoyer_devis(complement, PRIX_COMPLEMENT, objet="Pièce à remplacer")
        assert envoi.status_code == 201, envoi.text
        assert (envoi.json()["frais"], envoi.json()["marge"]) == (471, 4634)
        enquete.tout_lire()  # complément en attente

        enquete.cliente.examiner("accord", d.repondre(envoi.json()["id"], "accepter"))
        pieces += d.photos(intervention_id, "apres")
        enquete.premier.examiner("fin", d.agir(intervention_id, "terminer"))
        enquete.variantes["piece_id"] = pieces
        enquete.tout_lire()  # preuves envoyées

        enquete.cliente.examiner("validation", d.valider())
        enquete.refermer_le_lieu()  # la mission finie, le lieu se referme
        enquete.tout_lire()
        for partie in enquete.parties:
            assert partie.vus == partie.attendus, partie.nom

    assert enquete.lectures_reussies > 80


# L'argent : paiements des deux côtés, retenue, facture et retour sous garantie.
RETENUE = 1_913
VERSE_MAIN_OEUVRE = PREMIER[0] - RETENUE  # 29 424
PREMIER_SOLDE = 20_000
RESTE_APRES_ACOMPTE = PRIX_CLIENT - 35_045  # 52 566
MARGE_DU_DOSSIER = PRIX_CLIENT - sum(PREMIER) - FRAIS_REELS  # 42 742

REF_SOLDE = "REF-SOLDE-SECRETE"
REF_MATERIAUX = "REF-MATERIAUX-SECRETE"
REF_MAIN_OEUVRE = "REF-MAINOEUVRE-SECRETE"
MOTIF_RETENUE = "Motif de retenue confidentiel"
PANNE = "Panne décrite par la cliente seule"
CONSIGNE = "Consigne réservée au réparateur"


def test_rien_ne_traverse_avec_largent(terrain: DossierTerrain) -> None:
    enquete, d = EnqueteTerrain(terrain), terrain
    # Ce scénario ne comporte pas de travail en plus.
    enquete.cliente.attendus -= {PRIX_COMPLEMENT}
    enquete.premier.attendus -= set(COMPLEMENT)
    enquete.cliente.interdits |= {RETENUE, VERSE_MAIN_OEUVRE, MARGE_DU_DOSSIER}
    enquete.cliente.secrets |= {REF_MATERIAUX, REF_MAIN_OEUVRE, MOTIF_RETENUE, CONSIGNE}
    enquete.cliente.champs += ("justificatif", "indemnite", "numero_paiement")
    enquete.premier.interdits -= {RETENUE, VERSE_MAIN_OEUVRE}
    enquete.premier.interdits |= {RESTE_APRES_ACOMPTE, PREMIER_SOLDE, MARGE_DU_DOSSIER}
    enquete.premier.attendus |= {RETENUE, VERSE_MAIN_OEUVRE}
    prives = {REF_SOLDE, PANNE}
    enquete.premier.secrets |= prives
    for partie in (enquete.second, enquete.renonce):
        partie.interdits |= {
            RETENUE,
            VERSE_MAIN_OEUVRE,
            RESTE_APRES_ACOMPTE,
            MARGE_DU_DOSSIER,
        }
        partie.secrets |= prives | {REF_MATERIAUX, REF_MAIN_OEUVRE, MOTIF_RETENUE, CONSIGNE}

    d.prendre_en_charge()
    offres = {}
    for partie, (main_oeuvre, materiaux) in (
        (enquete.premier, PREMIER),
        (enquete.second, SECOND),
    ):
        offres[partie] = d.consulter(partie.compte).json()["id"]
        d.proposer(partie.compte, offres[partie], main_oeuvre=main_oeuvre, materiaux=materiaux)
    devis_id = d.envoyer_devis(offres[enquete.premier], PRIX_CLIENT).json()["id"]
    d.repondre(devis_id, "accepter")
    d.localiser(**LIEU_SECRET)
    d.payer(35_045, REFERENCE, frais=FRAIS_REELS)
    d.donner_photo(d.premier)
    mission = d.affecter().json()["id"]
    enquete.ouvrir_le_lieu()
    enquete.premier.secrets |= prives

    recu = d.justificatif(mission)
    verse = d.verser("materiaux", PREMIER[1], justificatif_id=recu, reference=REF_MATERIAUX)
    assert verse.status_code == 201, verse.text
    pieces = d.photos(mission, "avant")
    d.agir(mission, "demarrer")
    pieces += d.photos(mission, "apres")
    d.agir(mission, "terminer")
    d.valider()
    enquete.refermer_le_lieu()
    enquete.premier.secrets |= prives
    # Le motif de la retenue est écrit pour le réparateur concerné, et lui seul.
    assert d.retenir(RETENUE, motif=MOTIF_RETENUE).status_code == 201
    assert d.imputer(RETENUE).status_code == 201
    assert d.verser("main_oeuvre", VERSE_MAIN_OEUVRE, reference=REF_MAIN_OEUVRE).is_success
    facture = d.facturer()
    assert facture.status_code == 201, facture.text
    assert d.payer(PREMIER_SOLDE, REF_SOLDE, objet="solde").status_code == 201

    enquete.variantes = {
        "demande_id": [d.id],
        "offre_id": list(offres.values()),
        "reparateur_id": [str(p.compte.utilisateur.id) for p in (enquete.premier, enquete.second)],
        "utilisateur_id": [str(d.cliente.utilisateur.id)],
        "entreprise_id": [d.demande()["entreprise_id"]],
        "piece_id": [recu, *pieces],
        "intervention_id": [mission],
        "diagnostic_id": [str(uuid.uuid4())],
        "preuve_id": [str(uuid.uuid4())],
        # Annuaire : les trois prestataires du dossier, et une photo de réalisation inconnue.
        "prestataire_id": [str(p.compte.utilisateur.id) for p in enquete.parties[1:]],
        "photo_id": [str(uuid.uuid4())],
        "cle": ["marge_min_taux"],
    }
    enquete.tout_lire()  # facturée, en partie payée
    assert d.telecharger(d.cliente, recu) == 404
    assert d.telecharger(d.second, recu) == 404

    retour = d.signaler_panne(PANNE)
    assert retour.status_code == 201
    retour_id = retour.json()["id"]
    assert d.planifier_retour(retour_id, CONSIGNE).status_code == 200
    enquete.ouvrir_le_lieu()
    enquete.premier.secrets |= prives
    enquete.tout_lire()  # retour planifié : l'adresse revient au seul réparateur concerné
    assert TEXTES_DU_LIEU | {CONSIGNE} <= enquete.premier.textes

    d.cloturer_retour(retour_id, "realise")
    enquete.refermer_le_lieu()
    enquete.premier.secrets |= prives
    enquete.tout_lire()

    # La fouille n'a pas tourné à vide : le réparateur a bien reçu ce qui est à lui.
    assert {MOTIF_RETENUE, REF_MAIN_OEUVRE} <= enquete.premier.textes
    for partie in enquete.parties:
        assert partie.vus == partie.attendus, partie.nom
    assert enquete.lectures_reussies > 80


# Diagnostic : la visite du premier, puis les travaux confiés au second.
PRIX_VISITE = 7_877
PART_VISITE = 4_243
ACOMPTE_RESTANT = 35_045 - PRIX_VISITE  # 27 168
# Marge du devis, visite comprise dans les coûts.
MARGE_AVEC_VISITE = PRIX_CLIENT - sum(SECOND) - PART_VISITE - 2628  # 33 044


def test_rien_ne_traverse_avec_le_diagnostic(terrain: DossierTerrain) -> None:
    d = terrain
    enquete = EnqueteTerrain(d)
    tout_visite = {PRIX_VISITE, PART_VISITE, ACOMPTE_RESTANT, MARGE_AVEC_VISITE}
    enquete.cliente.interdits |= tout_visite - {PRIX_VISITE, ACOMPTE_RESTANT}
    enquete.cliente.attendus = {PRIX_CLIENT, 35_045, PRIX_VISITE, ACOMPTE_RESTANT}
    enquete.premier.interdits |= tout_visite - {PART_VISITE}
    enquete.premier.attendus = {*PREMIER, PART_VISITE}
    enquete.second.attendus = set(SECOND)
    for partie in (enquete.second, enquete.renonce):
        partie.interdits |= tout_visite

    d.regler("diagnostic_prix_client", PRIX_VISITE)
    d.regler("diagnostic_part_reparateur", PART_VISITE)
    d.prendre_en_charge()
    base = f"{d.base}/diagnostics"
    visite = d.http.post(base, headers=d.operateur.headers).json()["id"]
    accord = d.http.post(f"{base}/{visite}/accepter", headers=d.cliente.headers)
    enquete.cliente.examiner("accord pour la visite", accord)
    assert d.payer(PRIX_VISITE).status_code == 201
    offres = {}
    for partie, (main_oeuvre, materiaux) in (
        (enquete.premier, PREMIER),
        (enquete.second, SECOND),
    ):
        offres[partie] = d.consulter(partie.compte).json()["id"]
        d.proposer(partie.compte, offres[partie], main_oeuvre=main_oeuvre, materiaux=materiaux)
    d.donner_photo(d.premier)
    d.localiser(**LIEU_SECRET)
    planification = {"reparateur_id": str(d.premier.utilisateur.id), **creneau()}
    reponse = d.http.post(
        f"{base}/{visite}/planifier", json=planification, headers=d.operateur.headers
    )
    assert reponse.status_code == 200, reponse.text

    enquete.variantes = {
        "demande_id": [d.id],
        "offre_id": list(offres.values()),
        "reparateur_id": [str(p.compte.utilisateur.id) for p in (enquete.premier, enquete.second)],
        "utilisateur_id": [str(d.cliente.utilisateur.id)],
        "entreprise_id": [d.demande()["entreprise_id"]],
        "piece_id": [str(uuid.uuid4())],
        "intervention_id": [str(uuid.uuid4())],
        "diagnostic_id": [visite],
        "preuve_id": [str(uuid.uuid4())],
        # Annuaire : les trois prestataires du dossier, et une photo de réalisation inconnue.
        "prestataire_id": [str(p.compte.utilisateur.id) for p in enquete.parties[1:]],
        "photo_id": [str(uuid.uuid4())],
        "cle": ["marge_min_taux"],
    }
    enquete.ouvrir_le_lieu()
    enquete.tout_lire()  # visite programmée : le lieu pour le seul réparateur désigné
    assert TEXTES_DU_LIEU <= enquete.premier.textes

    d.db.execute(update(Diagnostic).values(creneau_debut=maintenant() - timedelta(minutes=1)))
    d.db.commit()
    faite = d.http.post(f"/api/v1/moi/diagnostics/{visite}/realiser", headers=d.premier.headers)
    enquete.premier.examiner("visite faite", faite)
    enquete.refermer_le_lieu()
    enquete.tout_lire()

    devis = d.envoyer_devis(offres[enquete.second], PRIX_CLIENT).json()
    assert (devis["cout_visite"], devis["marge"]) == (PART_VISITE, MARGE_AVEC_VISITE)
    enquete.cliente.examiner("accord", d.repondre(devis["id"], "accepter"))
    assert d.payer(ACOMPTE_RESTANT).status_code == 201
    assert d.verser("main_oeuvre", PART_VISITE).status_code == 201
    enquete.tout_lire()  # travaux confiés à un autre, visite payée

    for partie in enquete.parties:
        assert partie.vus == partie.attendus, partie.nom
