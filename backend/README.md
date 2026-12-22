# BARA'CHAP — backend

API FastAPI de BARA'CHAP : réparations et petits travaux partout en Côte d'Ivoire. La référence
fonctionnelle est le cahier des charges v2.

## Prérequis

- [uv](https://docs.astral.sh/uv/) (installe Python 3.13 tout seul)
- Docker Desktop, démarré

## Démarrer

Toutes les commandes se lancent depuis le dossier `backend/` du dépôt (le front est dans `frontend/`).

```powershell
Copy-Item .env.example .env        # la première fois, puis remplir SECRET_KEY et CLE_CHIFFREMENT
uv sync                            # installe les dépendances
docker compose up -d --wait        # démarre PostgreSQL (port 5434) et la boîte mail de dev (8026)
uv run alembic upgrade head        # applique les migrations
uv run uvicorn app.main:app --reload --port 8001
```

Dans un second terminal, les tâches automatiques (voir plus bas) :

```powershell
uv run python -m app.cli planifier
```

- Documentation interactive : <http://127.0.0.1:8001/docs> (désactivée en production)
- État de l'API et de la base : <http://127.0.0.1:8001/api/v1/health>
- Boîte mail de développement (Mailpit) : <http://127.0.0.1:8026>. Elle reçoit les codes de
  connexion et les notifications, si `.env` contient `SMTP_HOTE=127.0.0.1`, `SMTP_PORT=1026` et
  `SMTP_SECURITE=aucune`. Rien ne part vers une vraie boîte.

Le premier administrateur se crée en ligne de commande :

```powershell
uv run python -m app.cli creer-admin --email prenom@exemple.ci --telephone 0700000000 --nom "Prénom Nom"
```

Le mot de passe est demandé au clavier (ou lu dans `MOT_DE_PASSE_COMPTE`). Pour un compte
existant sans mot de passe, ou bloqué : `uv run python -m app.cli definir-mot-de-passe --email …`.

## Connexion

Tout le monde se connecte avec son **adresse e-mail** et son **mot de passe**. Les codes à
6 chiffres envoyés par e-mail (SMTP) servent à vérifier l'adresse à l'inscription et à choisir
un nouveau mot de passe. Le téléphone n'identifie personne : c'est un contact demandé à
l'inscription, non vérifié.

**Compte d'envoi des e-mails.** L'administrateur le règle dans l'application (Équipe → E-mails),
sans toucher au `.env` :

- `GET /api/v1/admin/courriel` : le réglage en cours (`source` : `administration`, `serveur` ou
  `aucune`). Le mot de passe n'est jamais renvoyé.
- `PUT /api/v1/admin/courriel` : Gmail (adresse + mot de passe d'application), Brevo (identifiant +
  clé SMTP + adresse d'expédition) ou un autre serveur. La connexion est **vérifiée avant
  l'enregistrement** (`400 identifiants_refuses`, `502 serveur_injoignable`). Un mot de passe vide
  garde celui déjà enregistré.
- `POST /api/v1/admin/courriel/test` : envoie un e-mail d'essai.

Le mot de passe est chiffré en base (AES-GCM, clé `CLE_CHIFFREMENT`). Ordre de priorité : le
réglage de l'application, puis les variables `SMTP_*` du `.env`, puis, en développement
seulement, l'affichage du code dans le terminal (ou la boîte Mailpit si `.env` la désigne). En
production sans aucun réglage, l'envoi est refusé. Voir aussi
[docs/mise-en-production.md](docs/mise-en-production.md).

**Inscription**

1. `POST /api/v1/auth/code` avec `{"email": "awa@exemple.ci"}`.
2. `POST /api/v1/auth/verifier` avec l'adresse et le code : un `jeton_inscription` (ou
   directement un `jeton` si l'adresse a déjà un compte).
3. `POST /api/v1/auth/creer-compte` avec le `jeton_inscription` : **particulier** ou
   **entreprise**, nom, téléphone, mot de passe, **code secret** à 4 chiffres, ce que la personne
   veut (`client` : trouver des prestataires, `prestataire` : proposer ses services, ou les deux),
   commune et quartier. Voir « Comptes » plus bas. Les anciennes routes
   `/auth/inscription` (client entreprise) et `/auth/inscription-reparateur` restent en service.

**Connexion** : `POST /api/v1/auth/connexion` avec `{"email", "mot_de_passe"}`. Même réponse
d'erreur (401 `identifiants_invalides`) que l'adresse existe ou non, et même blocage après 5
échecs (429 `compte_bloque`) : une adresse sans compte se bloque comme une vraie.

**Changer son mot de passe** (connecté) : `PUT /api/v1/moi/mot-de-passe` avec
`{"ancien", "nouveau"}`. Un ancien erroné compte comme un échec de connexion (même blocage). Les
autres sessions sont fermées, celle en cours reste ouverte. Compte sans mot de passe (ouvert avec
Google) : `ancien` absent, mais la connexion doit dater de moins de 10 minutes
(`SESSION_RECENTE_MINUTES`), sinon 403 `reconnexion_requise` : un jeton volé ne suffit pas à
poser un mot de passe.

**Déconnexion** : `POST /api/v1/auth/deconnexion` ferme la session en cours ;
`POST /api/v1/auth/deconnexion-partout` ferme toutes celles du compte (téléphone perdu).

**Mot de passe oublié** : `POST /api/v1/auth/code`, puis `POST /api/v1/auth/mot-de-passe` avec
`{"email", "code", "mot_de_passe"}`. Le compte est débloqué, les autres sessions sont fermées.

### Connexion avec Google

`POST /api/v1/auth/google` avec `{"credential": "<jeton d'identité remis par Google>"}`. Le back
vérifie lui-même le jeton : signature RS256 avec les clés publiques de Google (gardées en mémoire
le temps de leur `Cache-Control`), émetteur `accounts.google.com`, destinataire
`GOOGLE_CLIENT_ID`, expiration, adresse vérifiée par Google.

- Compte Google déjà rattaché, ou adresse Gmail d'un compte existant : **connexion** (même
  réponse que `/auth/connexion`). Le compte Google (`sub`) est alors rattaché au compte.
  Pour une adresse hors Gmail, le rattachement n'est accepté que si Google gère le domaine
  (Google Workspace) ; sinon 409 `google_non_rattachable` (se connecter par mot de passe).
- Adresse inconnue : `{"inscription_requise": true, "jeton_inscription", "email", "nom"}`. Le
  jeton (aléatoire, 15 minutes, usage unique) s'utilise avec `POST /auth/creer-compte` **sans
  code e-mail** ; l'adresse vient du serveur, jamais du navigateur.
- Sans `GOOGLE_CLIENT_ID` : 404 `google_non_configure`.

**Obtenir l'identifiant Google** (gratuit, 5 minutes) :

1. https://console.cloud.google.com → créer (ou choisir) un projet.
2. « API et services » → « Écran de consentement OAuth » : type **Externe**, nom
   « BARA'CHAP », adresse d'assistance, logo facultatif. Champs d'application : `openid`,
   `email`, `profile` (les seuls utilisés). Publier l'application (« En production »).
3. « API et services » → « Identifiants » → « Créer des identifiants » → « ID client OAuth » →
   type **Application Web**.
4. « Origines JavaScript autorisées » : `http://localhost:5173` (et `http://localhost` : exigé
   par Google pour le bouton en local) puis le domaine de production, par exemple
   `https://app.barachap.ci`. Aucune « URI de redirection » n'est nécessaire.
5. Copier l'**ID client** (`…apps.googleusercontent.com`) dans `GOOGLE_CLIENT_ID` (`.env` du
   back) et `VITE_GOOGLE_CLIENT_ID` (`.env.local` du front), puis redémarrer les deux. Ce n'est
   pas un secret ; aucun « code secret du client » n'est utilisé.

En production, la CSP de `frontend/deploy/nginx.conf` autorise déjà les adresses de Google.

Envoyer ensuite l'en-tête `Authorization: Bearer <jeton>`. Dans `/docs`, utiliser le bouton
« Authorize ».

| Règle | Valeur |
|---|---|
| Mot de passe | 8 à 128 caractères, au moins une lettre et un chiffre ; empreinte scrypt salée |
| Mots de passe erronés | 5 à la suite : compte bloqué 15 minutes (`CONNEXION_MAX_ECHECS`, `CONNEXION_BLOCAGE_MINUTES`) |
| Validité d'un code | 5 minutes, 5 essais |
| Envois par adresse e-mail | 1 par minute, 5 par heure, 10 par jour |
| Envois par adresse IP | 30 par heure (les adresses ne sont pas enregistrées en clair) |
| Durée d'une connexion | 30 jours, révocable (déconnexion, déconnexion partout, nouveau mot de passe, désactivation du compte) |
| Téléphones acceptés (contact) | Mobiles ivoiriens (01, 05, 07) ; un même numéro peut servir à plusieurs comptes |
| Adresses e-mail | Passées en minuscules ; une seule par compte |

Les erreurs métier ont la forme `{"detail": "message", "code": "identifiant_stable"}`.
Les frontends doivent se fier au `code`.

## Comptes : particulier ou entreprise, client et/ou prestataire

**Type de compte.** Un **particulier** ne saisit ni nom d'entreprise ni contact de facturation :
ils sont déduits (son nom, puis « nom, adresse e-mail »). Une **entreprise** donne son nom. Le type
est gardé sur le compte (`type_compte`) et sur l'entreprise cliente (`type_client`) ; les clients
inscrits avant sont des entreprises.

**Capacités.** Un compte du public est **client** (il a une entreprise, éventuellement à son seul
nom : il publie des besoins), **prestataire** (il a une fiche de réparateur : il propose ses
services), ou les deux. Les droits suivent ces capacités, plus le seul rôle : `role` distingue le
personnel (opérateur, administrateur), qui n'a aucune capacité, et ne dit pour le public que la
première capacité choisie (`client` quand la personne choisit les deux). Sur ses propres demandes,
un compte double agit en client ; ailleurs, en prestataire.

| Action | Qui | Route (préfixe `/api/v1`) |
|---|---|---|
| S'inscrire (après `/auth/code` et `/auth/verifier`) | Public | `POST /auth/creer-compte` |
| Devenir client / prestataire | Compte du public | `POST /moi/client`, `POST /moi/prestataire` |
| Voir son compte et ses capacités | Tous | `GET /moi` (`est_client`, `est_prestataire`, `type_compte`, `a_code_secret`, `a_photo`, `photo_url`) |
| Modifier son nom, son téléphone | Tous | `PATCH /moi` |
| Changer sa photo de profil | Tous | `PUT /moi/photo` |
| Voir la photo de profil d'un compte | Tout compte connecté | `GET /utilisateurs/{id}/photo` |
| Choisir ou changer son code secret (avec son mot de passe) | Tous | `PUT /moi/code-secret` |
| Changer son numéro Mobile Money | Prestataire | `PUT /moi/numero-paiement` |

- Un prestataire nouveau, par l'inscription ou par `POST /moi/prestataire`, suit le parcours des
  candidats (ci-dessous) : fiche `en_attente`, documents, envoi, examen.
- La photo de profil d'un candidat dont le dossier est entre ses mains (`en_attente`, `refuse`)
  devient aussi sa photo du visage. Après l'envoi, la photo vérifiée par BARA'CHAP ne change plus
  par cette route. Chaque usage garde son propre fichier.

**Code secret** (comme Wave). Quatre chiffres, empreinte scrypt comme le mot de passe. Il est
demandé, dans le champ `code_secret` du corps, pour **accepter un devis** et **changer le numéro
Mobile Money** (`PUT /moi/numero-paiement`, ou `numero_paiement` dans `PATCH /moi/inscription`).
Un compte sans code secret (compte ancien) n'est pas bloqué : le code n'est exigé que s'il existe.

| Règle | Valeur |
|---|---|
| Code absent | 403 `code_secret_requis` |
| Code faux | 403 `code_secret_invalide` (« encore N essais ») |
| 5 erreurs à la suite | Actions sensibles bloquées 15 min : 429 `code_secret_bloque`, `Retry-After` (`CODE_SECRET_MAX_ECHECS`, `CODE_SECRET_BLOCAGE_MINUTES`) |
| Changer le code | `PUT /moi/code-secret` avec le mot de passe ; un mot de passe faux compte comme un échec de connexion |

## Qui peut faire quoi

« Client » et « Réparateur » désignent ici des **capacités** : un compte qui a les deux cumule
les deux colonnes.

| Action | Client | Réparateur | Opérateur | Admin |
|---|---|---|---|---|
| Voir son compte (`/moi`), modifier son profil, sa photo, son code secret | Oui | Oui | Oui | Oui |
| Ajouter l'autre capacité (client ou prestataire) | Oui | Oui | | |
| Modifier sa propre entreprise | Oui | | | |
| Consulter entreprises et réparateurs | | | Oui | Oui |
| Créer, modifier, valider, refuser, suspendre | | | | Oui |
| S'inscrire comme réparateur, compléter et envoyer son dossier | | Le sien | | |
| Examiner un dossier d'inscription (preuves, référence) | | | | Oui |
| Modifier les paramètres | | | | Oui |
| Créer une demande | Oui | | | |
| Voir et annuler une demande | Les siennes | | Toutes | Toutes |
| Prendre en charge, lire le journal | | | Oui | Oui |
| Lire et envoyer des messages | Son fil | Son fil | Tous les fils | Tous les fils |
| Consulter un réparateur, voir toutes les offres | | | Oui | Oui |
| Proposer un prix, renoncer | | Ses offres | | |
| Préparer et envoyer un devis, relancer | | | Oui | Oui |
| Envoyer un devis sous la marge minimale | | | | Oui, avec un motif |
| Voir les devis | Les siens, sans coûts ni marge | | Oui | Oui |
| Accepter ou refuser un devis | Les siens | | | |
| Proposer un diagnostic, le programmer, l'annuler | | | Oui | Oui |
| Accepter ou refuser un diagnostic | Les siens | | | |
| Constater la visite de diagnostic | | Ses visites | Oui | Oui |
| Retirer un devis sans réponse | | | Oui | Oui |
| Saisir ou corriger un paiement | | | | Oui |
| Voir les paiements | Les siens | Les siens | Tous | Tous |
| Émettre une facture | | | | Oui |
| Voir les factures | Les siennes | | Toutes | Toutes |
| Voir les finances d'un dossier, l'encours d'un client | | | Oui | Oui |
| Liste des réparateurs à payer, retenues | | | | Oui |
| Ouvrir un litige | Ses demandes | Ses missions | Oui | Oui |
| Trancher un litige, ajuster une annulation | | | | Oui |
| Signaler une panne sous garantie | Ses demandes | | Oui | Oui |
| Planifier et clore un retour | | | Oui | Oui |
| Indiquer le lieu et le contact sur place | Oui | | Oui | Oui |
| Affecter, changer le créneau, remplacer | | | Oui | Oui |
| Affecter un remplaçant sous la marge minimale | | | | Oui, avec un motif |
| Voir l'intervention | La sienne, sans prix | Ses missions | Toutes | Toutes |
| Envoyer des photos, démarrer, terminer, signaler un complément | | Ses missions | | |
| Valider le travail | Le sien | | | |
| Voir la pièce d'identité d'un réparateur | | | | Oui |
| Lire le journal des consultations | | | | Oui |
| Voir les relances, les indicateurs, les tâches | | | | Oui |

La matrice complète est vérifiée par `tests/test_droits.py` : une nouvelle route y fait
échouer les tests tant que ses droits n'y sont pas déclarés.

## Inscription d'un réparateur

Le réparateur s'inscrit lui-même ; l'administrateur peut aussi créer sa fiche
(`POST /admin/reparateurs`). Ce parcours en ligne remplace la règle du cahier des charges
« compte créé et validé par l'administrateur ».

1. Le candidat vérifie son adresse e-mail (`/auth/code`, `/auth/verifier`), puis
   `POST /auth/inscription-reparateur` : nom, téléphone, mot de passe, métiers, communes, numéro de paiement
   et une **référence** (une autre personne, avec son numéro).
2. Il envoie sa photo (`PUT /moi/inscription/photo`), sa pièce d'identité
   (`PUT /moi/inscription/piece-identite`) et au moins une **preuve du métier**
   (`POST /moi/inscription/preuves` : `diplome`, `attestation` ou `realisation`).
3. `POST /moi/inscription/envoyer`. `GET /moi/inscription` dit ce qui manque.
4. L'administrateur liste les dossiers (`GET /reparateurs?statut=a_examiner`), les examine
   (`GET /admin/reparateurs/{id}/dossier`, pièce d'identité et preuves), appelle la
   référence, puis valide ou refuse.

| Statut | Sens | Le candidat peut modifier |
|---|---|---|
| `en_attente` | Dossier pas encore envoyé | Oui |
| `a_examiner` | Envoyé | Non |
| `refuse` | Refusé, avec un motif qu'il lit | Oui, puis il renvoie |
| `valide` | Admis : il peut recevoir des missions | Non |
| `suspendu` | Écarté | Non |

- La validation exige toujours le **contrat signé** et l'**identité vérifiée**, deux dates
  que seul l'administrateur saisit (`PATCH /admin/reparateurs/{id}`).
- Remplacer la pièce d'identité efface la date de vérification.
- Tant qu'il n'est pas validé, un candidat ne reçoit ni consultation ni mission.
- 8 preuves au maximum, en photo (JPEG, PNG, WebP) : un diplôme se photographie.
- Aucun message ne prévient le candidat de la décision : il la lit dans son dossier.

### Protection de ses données

| Donnée | Qui la voit |
|---|---|
| Pièce d'identité, preuves, référence | L'administrateur, et le candidat pour sa référence |
| Photo du visage | L'équipe, et le client avant la venue du réparateur |
| Téléphone, numéro de paiement | L'équipe (opérateur compris), jamais le client |

- **Journal des consultations** : chaque ouverture d'un dossier, d'une pièce d'identité ou
  d'une preuve par un administrateur est notée (`GET /admin/consultations`, filtre
  `reparateur_id`). La base interdit de modifier ou d'effacer ces lignes.
- **Effacement** : une inscription en ligne refusée ou jamais envoyée, sans geste du candidat
  depuis 30 jours (`conservation_candidature_jours`, à confirmer avec un juriste), perd sa
  photo, sa pièce d'identité, ses preuves et sa référence. Le nom, le téléphone, les métiers,
  les communes et le numéro de paiement restent. Il faut que le planificateur tourne.
- **Chiffrement** : photo, pièce d'identité et preuves sont chiffrées sur le disque
  (AES-256-GCM, `CLE_CHIFFREMENT` dans `.env`). L'application les déchiffre à la lecture,
  après avoir contrôlé les droits. La clé perdue, les documents le sont aussi.
- Le chiffrement ne protège ni d'un compte administrateur volé, ni d'un serveur compromis.
  La base (référence, numéros) et les fichiers des demandes ne sont pas chiffrés par
  l'application : chiffrer les sauvegardes. Elles gardent ce qui a été effacé depuis.

## Profils & marché : annuaire, opportunités, tableaux de bord

Détail des corps et des réponses : contrat d'API v2 (section « Agent B »).

| Action | Qui | Route (préfixe `/api/v1`) |
|---|---|---|
| Lire, modifier son profil public (description ≤ 600, horaires, disponible, métiers, communes) | Prestataire | `GET`, `PATCH /moi/prestataire` |
| Ajouter, retirer une photo de réalisation (12 au plus, légende ≤ 140) | Prestataire | `POST /moi/realisations`, `DELETE /moi/realisations/{id}` |
| Chercher un prestataire (`q`, `metier`, `commune`, `disponible`, `lat`, `lng`, `rayon_km`) | Tout compte connecté | `GET /prestataires` |
| Voir un profil, sa photo, ses réalisations | Tout compte connecté | `GET /prestataires/{id}`, `.../photo`, `.../realisations/{photo_id}` |
| Voir les besoins à prendre, dire « Je suis intéressé » ou se retirer | Prestataire validé | `GET /moi/opportunites`, `POST`/`DELETE /moi/opportunites/{demande_id}/interet` |
| Voir les prestataires intéressés par une demande | Personnel | `GET /demandes/{id}/interets` |
| Son tableau de bord (6 derniers mois) | Tout compte connecté | `GET /moi/activite` |
| Tableau de bord de l'équipe | Personnel | `GET /admin/activite` |

- **Annuaire** : seulement les prestataires validés dont le compte est actif ; les disponibles d'abord, puis les
  plus expérimentés (missions validées). Recherche sans casse ni accents sur le nom, la description, les métiers et
  les communes. Le téléphone y est public (bouton Appeler) ; jamais l'e-mail, le numéro de paiement, la pièce
  d'identité, la référence ni la notation interne. Un profil hors annuaire n'est visible que de son titulaire et du
  personnel.
- **Badges** calculés : `email_confirme` (inscription en ligne), `photo`, `telephone`, `reference`, `valide`.
- **Horaires** : plages `{jour: lun…dim, debut: "HH:MM", fin: "HH:MM"}`, 14 au plus, sans chevauchement le même jour.
- **Métiers** : une fois le dossier envoyé ou validé, le prestataire peut en retirer mais pas en ajouter
  (`metiers_a_faire_valider`) : un nouveau métier se fait vérifier par BARA'CHAP.
- **Opportunités** : demandes `NOUVELLE` ou `EN_QUALIFICATION` dont le métier et la commune correspondent au
  prestataire, les plus proches d'abord (voir « Géolocalisation »). Il lit la référence, le métier, la commune,
  l'urgence, la distance arrondie et la description, où les numéros de téléphone et adresses e-mail sont
  masqués ; jamais le client, l'adresse, la position ni le contact sur place.
  L'intérêt se signale une fois (le redire ne change rien) ; l'équipe consulte ensuite le prestataire par le flux
  habituel des offres.
- **Tableaux de bord** : volet client si le compte appartient à une entreprise (demandes, devis acceptés), volet
  prestataire s'il a une fiche (missions affectées, main-d'œuvre des missions validées). Les deux à la fois sont
  possibles. Équipe : demandes créées, interventions validées, devis acceptés, et les compteurs « prestataires à
  examiner » et « demandes à traiter ».

## Géolocalisation

Détail : contrat d'API v2 (section « Agent G — Géolocalisation »). Aucun service externe ni clé : la
commune la plus proche et les distances (formule de Haversine) se calculent avec la table locale des
centres des communes (`CENTRES` dans `app/modules/referentiel.py`, valeurs publiques approximatives).

| Action | Qui | Route (préfixe `/api/v1`) |
|---|---|---|
| Commune la plus proche d'un point (`lat`, `lng`) | Public, sans connexion | `GET /geo/commune` |
| Donner sa position de base (`latitude`, `longitude`, `precision_m?`) | Prestataire | `PUT /moi/position` |
| Chercher autour d'un point (`lat`, `lng`, `rayon_km` ≤ 100) | Tout compte connecté | `GET /prestataires` |
| Distance jusqu'à un prestataire (`lat`, `lng`) | Tout compte connecté | `GET /prestataires/{id}` |

- `GET /geo/commune` sert à l'inscription : elle est publique, soumise à la limite de débit générale
  (`LIMITE_REQUETES_PAR_MINUTE`, par adresse). 422 si les coordonnées manquent ou sont hors bornes.
- **Position du prestataire** : refusée hors du rectangle de la Côte d'Ivoire (422 `position_hors_pays`).
  Il la retrouve, exacte, dans `GET /moi/prestataire` (`position`). Elle n'est **jamais publiée telle
  quelle** : l'annuaire donne `position_approx` arrondie à 3 décimales (≈ 110 m) et une distance à
  0,1 km, calculée depuis cette position arrondie. Sans position, il est placé au centre de sa première
  commune (`distance_approx: true`).
- **Annuaire** : avec `lat` et `lng`, les plus proches d'abord, puis les critères habituels ; `rayon_km`
  écarte les plus éloignés. `lat` sans `lng` (ou `rayon_km` sans les deux) : 422.
- **Opportunités** : `distance_km` depuis la position du prestataire (sinon le centre de sa première
  commune) jusqu'au besoin, dont la position est arrondie à 2 décimales (≈ 1,1 km) ou remplacée par le
  centre de sa commune ; tri du plus proche au plus loin, puis du plus récent. Ni adresse ni coordonnées.

## Demandes, messages et fichiers

| Action | Route (préfixe `/api/v1`) |
|---|---|
| Créer, lister, lire | `POST /demandes`, `GET /demandes`, `GET /demandes/{id}` |
| Prendre en charge, annuler | `POST /demandes/{id}/prendre-en-charge`, `.../annuler` |
| Historique des statuts | `GET /demandes/{id}/journal` |
| Photos et vocaux de la panne | `POST` et `GET /demandes/{id}/pieces-jointes` |
| Messages | `GET` et `POST /demandes/{id}/messages`, `POST .../messages/fichier` |
| Télécharger un fichier | `GET /pieces-jointes/{id}/contenu` |
| Fils d'un réparateur | `GET /moi/fils` |

### Réseau faible : `cle_envoi`

Chaque création (demande, message, fichier) porte un identifiant `cle_envoi` (UUID)
choisi par le téléphone. En cas de coupure, **renvoyer avec la même clé** : le serveur
répond 200 avec ce qu'il avait déjà reçu, sans doublon. Un nouvel envoi doit avoir une
nouvelle clé.

Pour les nouveaux messages, rappeler `GET .../messages?apres=<dernier numero reçu>`.

### Fils de discussion

- Le client et BARA'CHAP échangent dans le fil `client`.
- Chaque réparateur a son propre fil avec BARA'CHAP : le personnel précise
  `canal=reparateur` et `reparateur_id`.
- Seul le personnel ouvre un fil réparateur, en écrivant à un réparateur validé et actif
  ou en le consultant.
- Un réparateur ne voit ni les autres fils, ni les fichiers du client, sauf ceux que
  BARA'CHAP partage avec lui en le consultant. Il n'a l'adresse qu'une fois affecté.

### Fichiers

| Type | Formats | Limite reçue | Traitement |
|---|---|---|---|
| Photo | JPEG, PNG, WebP | 5 Mo | Réécrite en JPEG sous 300 Ko, sans métadonnées (GPS compris) |
| Note vocale | OGG, WebM, M4A, AMR, MP3, WAV | 2 Mo | Conservée telle quelle |

Dix fichiers au plus par demande (hors messages), ajoutés tant qu'elle est `NOUVELLE` ou
`EN_QUALIFICATION`. Les fichiers sont dans `var/fichiers/` (réglable avec
`DOSSIER_STOCKAGE`) : à sauvegarder en même temps que la base.

## Prix : offres et devis

| Étape | Qui | Route (préfixe `/api/v1`) |
|---|---|---|
| Consulter un réparateur | Personnel | `POST /demandes/{id}/offres` |
| Voir ses consultations | Réparateur | `GET /moi/offres`, `GET /moi/offres/{id}` |
| Envoyer son prix, renoncer | Réparateur | `PUT /moi/offres/{id}/prix`, `POST .../decliner` |
| Comparer, écarter une offre | Personnel | `GET /demandes/{id}/offres`, `POST .../refuser` |
| Calculer la marge sans envoyer | Personnel | `GET /demandes/{id}/devis/simulation` |
| Envoyer le devis | Personnel | `POST /demandes/{id}/devis` |
| Lire les devis | Client, personnel | `GET /demandes/{id}/devis` |
| Accepter, refuser | Client | `POST .../devis/{devis_id}/accepter` ou `/refuser` |
| Relancer après un refus | Personnel | `POST /demandes/{id}/relancer` |

- La consultation se fait sur une demande `EN_QUALIFICATION`. Le texte lu par le
  réparateur est **rédigé par BARA'CHAP** : la description du client n'est jamais
  transmise telle quelle. N'y mettre ni coordonnées ni prix.
- Le réparateur corrige son prix librement tant que le devis n'est pas parti.
- Le devis copie les coûts de l'offre : ils ne changent plus ensuite.
- L'acompte, les frais et la marge sont calculés par le serveur.
- Le client accepte : la demande reste `DEVIS_ENVOYE` jusqu'à la saisie de l'acompte,
  et le devis n'expire plus. Les autres offres sont écartées. Le personnel voit
  `accord_client_le` sur la demande.
- Un devis sans réponse se **retire** avec un motif (`POST .../devis/{devis_id}/retirer`),
  pour le corriger.
- Annuler la demande annule le devis et écarte toutes les offres.

### Marge

Marge = prix client − main-d'œuvre − matériaux − frais de paiement. Elle doit atteindre
**à la fois** 20 % du prix client et 5 000 F. Avec 3 % de frais et un coût de 42 000 F,
le prix minimal est de 54 546 F.

La contrainte « prix client ≥ coût × 1,25 » du modèle de données du cahier des charges
n'est pas appliquée : elle laisse passer des marges inférieures à 20 %.

### Expiration

Passé son échéance, un devis ne peut plus être accepté et s'affiche `expire`. La demande
passe à `DEVIS_REFUSE` à la prochaine action sur ce devis, ou au passage de la tâche
`expirer-devis`.

## Diagnostic payant (pannes floues)

Quand la panne ne peut pas être chiffrée sur photo, BARA'CHAP propose une visite payante.
La demande reste `EN_QUALIFICATION` : le diagnostic a son propre suivi.

**À régler d'abord** : `diagnostic_prix_client` et `diagnostic_part_reparateur` (plus
petite). Tant qu'ils sont à zéro, aucun diagnostic ne se propose.

| Étape | Qui | Route (préfixe `/api/v1/demandes/{id}`) | État |
|---|---|---|---|
| Proposer | Personnel | `POST /diagnostics` | `propose` |
| Répondre | Client | `POST /diagnostics/{diagnostic_id}/accepter` ou `/refuser` | `accepte`, `refuse` |
| Saisir le paiement | Admin | `POST /paiements`, `objet=acompte` | |
| Programmer | Personnel | `POST .../planifier` (réparateur et créneau) | `planifie` |
| Voir sa visite | Réparateur | `GET /api/v1/moi/diagnostics` | |
| Constater | Réparateur ou personnel | `POST /api/v1/moi/diagnostics/{id}/realiser` ou `.../realiser` | `realise` |
| Abandonner avant la visite | Personnel | `POST .../annuler` avec un motif | `annule` |

- La visite se programme une fois **payée**, avec un réparateur **consulté** sur la demande
  (il rend compte dans son fil puis envoie son prix), en règle et avec photo, un lieu et un
  contact. Rappeler `.../planifier` change de réparateur ou de créneau.
- Aucun devis ne part tant qu'une visite est proposée, acceptée ou programmée.
- **Devis accepté** : le prix du devis comprend le diagnostic, la somme versée s'en déduit
  (acompte compris).
- **Devis refusé ou expiré** : le client a payé la visite, rien ne lui est rendu.

| Ce qui arrive | Le client doit | Le réparateur de la visite reçoit |
|---|---|---|
| Il refuse la visite proposée | Rien | Rien |
| Abandon avant la visite | Rien (à rembourser) | Rien |
| Visite faite, les travaux lui sont confiés | Le prix du devis | Rien de plus : comprise |
| Visite faite, travaux confiés à un autre | Le prix du devis | Sa part |
| Visite faite, devis refusé ou expiré | Le diagnostic | Sa part |
| Visite faite, le client annule | Le diagnostic | Sa part |
| Visite faite, BARA'CHAP annule | Rien, sauf ajustement par un administrateur | Sa part |

Après une visite, l'annulation par le personnel précise `a_la_demande_du_client`. Quand les
travaux vont à un autre réparateur, la part de la visite entre dans le coût du devis et
dans la marge minimale (`cout_visite`).

Un dossier qui s'arrête au diagnostic n'a **pas de facture** : à voir avec un comptable.

## Terrain : acompte, intervention, validation

| Étape | Qui | Route (préfixe `/api/v1`) | Statut obtenu |
|---|---|---|---|
| Saisir l'acompte | Admin | `POST /demandes/{id}/paiements` | `ACCEPTEE` |
| Indiquer le lieu | Client, personnel | `PUT /demandes/{id}/localisation` | |
| Affecter | Personnel | `POST /demandes/{id}/affecter` | `AFFECTEE` |
| Voir sa mission | Réparateur | `GET /moi/interventions` | |
| Voir qui vient | Client | `GET /demandes/{id}/intervention`, `.../photo-reparateur` | |
| Photos « avant », démarrer | Réparateur | `POST /moi/interventions/{id}/photos`, `.../demarrer` | `EN_COURS` |
| Photos « après », terminer | Réparateur | `.../photos`, `.../terminer` | `PREUVES_ENVOYEES` |
| Valider | Client | `POST /demandes/{id}/valider` | `VALIDEE` |

- **Acompte** : saisi à la main, après l'accord du client, en une ou plusieurs fois. La
  référence (transaction ou reçu) empêche une double saisie. `ACCEPTEE` quand le total
  atteint le montant du devis. D'autres acomptes restent possibles jusqu'à la facture.
- **Affectation** : acompte encaissé, réparateur validé **avec photo**, lieu (position ou
  adresse) et contact sur place, créneau futur avec fuseau.
- **Remplacement** (avant le début des travaux) : `.../desaffecter` avec un motif, puis
  consulter un autre réparateur et affecter avec son `offre_id`. Le prix client ne change
  pas ; sous la marge minimale, un administrateur doit déroger.
- **Preuves** : au moins 2 photos avant, 2 après, datées par le serveur. Le client les voit
  une fois le travail terminé.
- **Adresse** : le réparateur la reçoit à l'affectation et la perd à la validation ou s'il
  est remplacé.
- **Itinéraire** : avec une position GPS, le réparateur reçoit aussi `lien_carte`, une adresse
  Google Maps gratuite et sans clé. La position vient du téléphone du client.
- **Zone** : une position hors de la Côte d'Ivoire est refusée (`position_hors_pays`) : valeurs
  d'exemple de Swagger, latitude et longitude inversées, autre pays. C'est un rectangle autour
  du pays (`app/modules/referentiel.py`), pas la frontière exacte.
- **Communes** : les 13 communes du district d'Abidjan et les principales villes de l'intérieur
  (Bouaké, Yamoussoukro, San-Pédro, Korhogo, Daloa, Man…), dans `Commune`
  (`app/modules/referentiel.py`). Ajouter une ville ne demande pas de migration.

### Travail en plus (RG5)

1. Le réparateur le signale : `POST /moi/interventions/{id}/complement`.
2. Le personnel envoie un devis complémentaire (`POST /demandes/{id}/devis` avec l'offre
   et un `objet` lisible par le client). Marge minimale : 20 %, sans les 5 000 F. Pas
   d'acompte.
3. Le client accepte ou refuse. Le réparateur suit la `reponse` dans sa mission et ne fait
   le travail en plus que si elle vaut `accepte`.

Tant que la réponse manque, le travail ne peut pas être déclaré terminé. Pour débloquer :
écarter la demande (`.../offres/{offre_id}/refuser`).

### Validation automatique

Sans réponse du client sous 48 h, la tâche `valider-interventions` valide le travail. Un
litige ouvert la suspend. La validation démarre la garantie de 30 jours.

## Argent : paiements, factures, retenues

BARA'CHAP n'encaisse et ne verse rien par l'application : un administrateur **saisit** ce
qui a été payé. Aucun solde n'est enregistré, tout se calcule à partir des paiements.

### Les cinq paiements (`POST /demandes/{id}/paiements`)

| `objet` | Sens | Quand | Au plus |
|---|---|---|---|
| `acompte` | Client → BARA'CHAP | De l'accord (devis ou diagnostic) à la facture | Le prix convenu |
| `solde` | Client → BARA'CHAP | Après la facture, ou frais d'annulation | Ce qui reste dû |
| `materiaux` | BARA'CHAP → réparateur | Dès l'affectation, **avec un reçu** | Les matériaux prévus |
| `main_oeuvre` | BARA'CHAP → réparateur | Après la validation, pour une indemnité ou une visite de diagnostic | Ce qui reste dû |
| `remboursement` | BARA'CHAP → client | Après une annulation | Le trop-perçu |

- `materiaux` et `main_oeuvre` demandent `reparateur_id`. `materiaux` demande en plus
  `justificatif_id` : une photo du reçu envoyée par ce réparateur
  (`POST /moi/interventions/{id}/photos` avec `phase=justificatif`, ou dans son fil). Le
  client ne la voit jamais.
- **Corriger une saisie** : `POST .../paiements/{paiement_id}/annuler` avec un motif. La
  ligne reste, sa référence se libère. Un dossier clôturé à tort revient à `FACTUREE`.
  Pour annuler un versement déjà remboursé, annuler d'abord le remboursement.
- Aucun paiement au réparateur pendant un litige.

### Facture et clôture

| Action | Route (préfixe `/api/v1`) |
|---|---|
| Émettre (travail validé) | `POST /demandes/{id}/facture` |
| Lire, lister | `GET /demandes/{id}/facture`, `GET /factures?statut=en_retard` |

- Montant : la somme des devis acceptés. Numéros `F-2026-000001`, sans trou.
- La base interdit de modifier ou de supprimer une facture. Le nom et l'adresse du client
  sont ceux du jour d'émission.
- Échéance à 3 jours. La demande passe à `CLOTUREE` dès que tout est encaissé.
- Il n'y a ni TVA, ni avoir, ni PDF : à voir avec un comptable.

### Protection de la trésorerie

- **RG11** : une facture impayée depuis 15 jours bloque les nouvelles demandes du client.
- **RG12** : à l'accord sur un devis, ce que le client devrait après l'acompte ne doit pas
  dépasser son plafond (`GET /entreprises/{id}/encours`). L'administrateur peut relever le
  plafond (`PATCH /admin/entreprises/{id}`).

### Suivi et retenues

| Action | Route (préfixe `/api/v1`) |
|---|---|
| Finances et marge d'un dossier | `GET /demandes/{id}/finances` |
| Réparateurs à payer (sous 24 h) | `GET /admin/a-payer` |
| Suivi du réparateur | `GET /moi/paiements` |
| Décider une retenue (motif lu par le réparateur) | `POST /admin/reparateurs/{id}/retenues` |
| La prélever sur un dossier | `POST /demandes/{id}/imputations` |
| Corriger | `POST /admin/retenues/{id}/annuler`, `POST .../imputations/{id}/annuler` |

Des matériaux avancés à un réparateur remplacé apparaissent en `trop_verse` dans les
finances : les récupérer par une retenue.

## Annulation, litiges et garantie

### Annulation (`POST /demandes/{id}/annuler`)

| Moment | Ce que le client paie |
|---|---|
| Avant l'affectation | Rien : l'acompte est à rembourser |
| Après l'affectation, à sa demande | 5 000 F, plus les matériaux non récupérables |
| Après l'affectation, du fait de BARA'CHAP | Rien |
| Travaux commencés | Pas d'annulation directe : ouvrir un litige |

Le personnel qui annule un dossier affecté précise `a_la_demande_du_client`. Les matériaux
non récupérables et l'indemnité du réparateur s'ajoutent ensuite avec
`PUT /demandes/{id}/annulation` (administrateur).

Une visite de diagnostic déjà faite s'ajoute à ce que doit le client qui annule, quel que
soit le moment.

### Litiges

Entre l'affectation et la validation : `POST /demandes/{id}/litige` (client, personnel) ou
`POST /moi/interventions/{id}/litige` (réparateur). L'administrateur tranche avec
`POST /demandes/{id}/litige/trancher`, toujours avec un `motif` :

| `decision` | Résultat | Montants à indiquer |
|---|---|---|
| `reprendre_avant_travaux` | `AFFECTEE` | |
| `reprendre_travaux` | `EN_COURS`, nouvelles photos « après » | |
| `changer_reparateur` | `ACCEPTEE` | `indemnite_reparateur` |
| `valider` | `VALIDEE` | |
| `annuler` | `ANNULEE` | `montant_retenu_client`, `indemnite_reparateur` |

### Garantie

1. Le client signale la panne : `POST /demandes/{id}/garantie` (30 jours après la
   validation).
2. Le personnel planifie le retour (`.../{retour_id}/planifier`) avec une `consigne` pour
   le réparateur, qui retrouve l'adresse le temps du retour.
3. Il constate l'issue (`.../cloturer`) : `realise`, `non_honore` ou `refuse`.

Un retour non honoré peut donner lieu à une retenue.

## Tâches automatiques

`uv run python -m app.cli planifier` exécute les six tâches toutes les 5 minutes
(`--minutes` pour changer), jusqu'à Ctrl+C.

| Tâche | Effet |
|---|---|
| `expirer-devis` | Clôt les devis restés sans réponse (RG4) |
| `valider-interventions` | Valide les travaux restés sans réponse du client (RG9) |
| `envoyer-notifications` | Renvoie les notifications par e-mail qui n'ont pas pu partir tout de suite |
| `relancer-impayes` | Envoie les relances de paiement par e-mail (RG11) |
| `purger` | Efface les codes de connexion de plus de 2 jours et les connexions finies depuis 7 jours |
| `effacer-candidatures` | Efface les documents des inscriptions refusées ou abandonnées |

- Chacune se lance aussi seule (`python -m app.cli purger`) ; `taches` les passe toutes une
  fois, pour cron.
- Une tâche ne tourne jamais deux fois en même temps, et un dossier en erreur ne bloque pas
  les autres.
- `GET /admin/taches` montre la dernière exécution de chacune ; `en_retard` signale une tâche
  sans réussite depuis une heure.

### Relances de paiement

- Un **e-mail** à **J+3** puis à **J+7** de la facture, au client qui a déclaré la panne (ou un
  autre compte actif de son entreprise), avec le montant restant et la date du blocage. Il part
  par le même compte d'envoi que les codes de connexion.
- Seulement du lundi au samedi de 8 h à 18 h.
- Chaque relance part une fois. Après une interruption, seule la plus avancée est envoyée. Un
  envoi raté est retenté au passage suivant.
- `GET /admin/relances` (filtre `demande_id`) les liste.
- Les frais d'annulation, qui n'ont pas de facture, ne sont pas relancés.

En développement, sans serveur SMTP, l'e-mail s'affiche dans le terminal du planificateur. Pour en voir un sans
attendre : mettre `relance_1_jours` à 0, et élargir `heure_ouverture`, `heure_fermeture` et
`jours_ouvres_par_semaine` si besoin.

### Notifications par e-mail

Chacun est prévenu quand une action l'attend, sans avoir à ouvrir l'application :

| Quand | Qui | Ce que dit l'e-mail |
|---|---|---|
| Nouvelle demande | Les opérateurs actifs (à défaut, les administrateurs) | Référence, entreprise, métier, commune, urgence |
| Réparateur consulté (ou consulté de nouveau) | Ce réparateur | Référence, métier, commune, urgence. Ni le client ni la description |
| Travail en plus signalé par le réparateur | L'opérateur du dossier (à défaut, le personnel) | Le constat et le prix du réparateur |
| Devis envoyé (initial ou travail en plus) | Le client | Prix, acompte, échéance |
| Mission affectée | Le réparateur | Référence, métier, commune, créneau |
| Travaux terminés | Le client | Date de la validation automatique |

- L'e-mail part juste après la réponse de l'API. En cas d'échec, la tâche
  `envoyer-notifications` réessaie, puis abandonne après 5 échecs.
- Le message est rédigé au moment de l'envoi. Si le dossier a déjà avancé (devis accepté,
  demande prise en charge…), rien ne part.
- Aucun lien, et le cloisonnement des prix (RG7) s'applique : le client ne lit jamais le prix
  du réparateur. Le réparateur ne lit ni le prix client ni l'adresse, qu'il trouve dans
  l'application.
- Les comptes désactivés et les adresses factices `…@barachap.invalid` ne reçoivent rien.

## Indicateurs

`GET /admin/indicateurs?mois=2026-11` calcule les dix indicateurs du cahier (section 11),
avec leur cible. Les définitions, à valider, sont dans
[docs/indicateurs.md](docs/indicateurs.md).

## Réglages

Modifiables par l'administrateur (`PUT /admin/parametres/{cle}`). Les taux sont en
**pour mille** : 200 = 20 %. Un changement ne touche pas les devis déjà envoyés.

| Clé | Départ |
|---|---|
| `marge_min_taux` | 200 |
| `marge_min_montant` | 5 000 F |
| `marge_cible_min_taux`, `marge_cible_max_taux` | 250, 400 |
| `frais_encaissement_taux` | 30 (hypothèse à confirmer) |
| `frais_reversement_taux` | 0 |
| `acompte_taux` | 400 |
| `devis_validite_heures` | 48 |
| `consultation_max_reparateurs` | 3 |
| `preuves_photos_min` | 2 |
| `validation_auto_heures` | 48 |
| `garantie_jours` | 30 |
| `delai_paiement_client_jours` | 3 |
| `blocage_impaye_jours` | 15 |
| `delai_paiement_reparateur_heures` | 24 |
| `frais_deplacement_annulation` | 5 000 F |
| `diagnostic_prix_client`, `diagnostic_part_reparateur` | 0, 0 (à décider : sans eux, pas de diagnostic) |
| `plafond_encours_defaut` (pour les nouveaux clients) | 300 000 F |
| `conservation_candidature_jours` | 30 |
| `relance_1_jours`, `relance_2_jours` | 3, 7 |
| `heure_ouverture`, `heure_fermeture` (heure d'Abidjan) | 8, 18 |
| `jours_ouvres_par_semaine` (à partir du lundi) | 6 |
| `cible_…` (dix cibles des indicateurs) | Celles du cahier |

Les limites d'envoi des codes de connexion ne sont pas des règles de gestion : elles se règlent dans
`.env` (`OTP_MAX_PAR_JOUR`, `OTP_MAX_PAR_IP_PAR_HEURE`).

## Sites web autorisés

Un frontend dans un navigateur ne peut appeler l'API que si son adresse est dans
`CORS_ORIGINES` (fichier `.env`), par exemple `CORS_ORIGINES=http://localhost:5173`.
Plusieurs adresses se séparent par des virgules ; `*` est refusé.

## Réglages de protection

Dans `.env` (voir `.env.example`). Les valeurs par défaut conviennent pour commencer.

| Variable | Défaut | Rôle |
|---|---|---|
| `HOTES_AUTORISES` | vide (tous) | Noms de domaine sous lesquels l'API répond. À remplir en production |
| `LIMITE_REQUETES_PAR_MINUTE` | 600 | Requêtes par visiteur, sur toute l'API |
| `LIMITE_CONNEXION_PAR_MINUTE` | 60 | Requêtes par visiteur, en plus, sur `/auth/` |
| `DB_POOL_TAILLE`, `DB_POOL_DEBORDEMENT` | 8, 8 | Connexions à la base par processus |
| `WEB_CONCURRENCY` | 2 (image Docker) | Nombre de processus de l'API |
| `DB_DELAI_REQUETE_MS` | 30000 | Durée maximale d'une requête en base |

Détail de chaque protection : [docs/securite.md](docs/securite.md).

## Documentation

| Document | Pour quoi faire |
|---|---|
| [docs/guide-de-test.md](docs/guide-de-test.md) | Tout essayer à la main dans Swagger, pas à pas |
| [docs/securite.md](docs/securite.md) | Ce qui protège quoi, et ce qui n'est pas couvert |
| [docs/docker.md](docs/docker.md) | La démonstration complète dans Docker, avec des données inventées |
| [docs/tests-de-charge.md](docs/tests-de-charge.md) | Mesurer la tenue du serveur, et les résultats obtenus |
| [docs/ci-cd.md](docs/ci-cd.md) | Les contrôles à chaque envoi et la publication de l'image |
| [docs/mise-en-production.md](docs/mise-en-production.md) | Mettre en ligne : e-mail (SMTP), base, HTTPS, tâches, sauvegardes |
| [docs/transitions-statut.md](docs/transitions-statut.md) | Les statuts d'une demande et leurs passages |
| [docs/indicateurs.md](docs/indicateurs.md) | Les dix indicateurs de réussite |

## Mise en production

Voir [docs/mise-en-production.md](docs/mise-en-production.md) : serveur SMTP, rôle PostgreSQL
limité, HTTPS, tâches, sauvegardes.

## Docker

```powershell
uv run python scripts/preparer_demo.py
docker compose -f compose.demo.yaml --env-file .env.demo up -d --build api taches
docker compose -f compose.demo.yaml --env-file .env.demo --profile outils run --rm simulation
```

L'API et ses données inventées sont alors sur <http://127.0.0.1:8002/docs>. Le détail est dans
[docs/docker.md](docs/docker.md).

## Tester

La base doit être démarrée. Les tests utilisent une base séparée, `barachap_test`,
créée automatiquement.

```powershell
uv run pytest
uv run ruff check .
uv run ruff format --check .
```

Les mêmes contrôles tournent à chaque envoi sur GitHub ([docs/ci-cd.md](docs/ci-cd.md)). La
tenue en charge se mesure avec Locust ([docs/tests-de-charge.md](docs/tests-de-charge.md)).

## Migrations

Après avoir créé ou modifié un modèle, importez-le dans `app/models.py`, puis :

```powershell
uv run alembic revision --autogenerate -m "description courte"
uv run alembic upgrade head
```

Relisez toujours la migration générée avant de l'appliquer.

## Organisation

```
app/
  main.py        création de l'application
  models.py      liste des modèles, lue par Alembic
  cli.py         commandes d'administration
  api/           routeur principal et route de santé
  core/          configuration, base, sécurité (débit, en-têtes, journal), types partagés
  modules/
    auth/          codes de connexion par e-mail, sessions, contrôle des droits
    comptes/       utilisateurs et entreprises
    reparateurs/   inscription, fiches, documents et validation des réparateurs
    annuaire/      profil public des prestataires, réalisations, recherche
    opportunites/  besoins publiés proposés aux prestataires, intérêts
    activite/      tableaux de bord (six derniers mois)
    geo/           commune la plus proche, distances, positions publiques arrondies
    parametres/    valeurs des règles de gestion
    demandes/      demandes, transitions de statut, journal
    echanges/      messages et fichiers
    offres/        consultation des réparateurs et leurs prix
    devis/         marge, acompte, réponse du client, expiration
    diagnostics/   visite payante avant le devis
    paiements/     saisie des paiements, soldes, retenues
    factures/      émission et numérotation des factures
    interventions/ affectation, photos, compléments, validation
    litiges/       ouverture et décision
    garantie/      retours gratuits après validation
    indicateurs/   les dix indicateurs de réussite
    taches/        tâches planifiées et leur suivi
migrations/      migrations Alembic
tests/           tests automatiques
simulation/      données inventées pour la démonstration (absentes de l'image de production)
charge/          scénario du test de charge (Locust)
scripts/         préparation de la démonstration
docs/            décisions fonctionnelles, sécurité, Docker, charge, CI/CD, mise en production
Dockerfile       image de production (api) et image d'outils (outils)
compose.demo.yaml  la démonstration complète
.github/         pipeline d'intégration et de livraison continues
```

Chaque domaine métier a son dossier : modèles, schémas, règles (`service.py`) et routes
(`router.py`).

## Conventions

- Montants : entiers en FCFA.
- Dates : stockées avec fuseau, en UTC (l'heure d'Abidjan).
- Les valeurs chiffrées des règles de gestion sont des paramètres, pas des constantes
  dans le code.

## Avancement

| Lot | Contenu | État |
|---|---|---|
| 0 | Socle : structure, configuration, base, migrations, tests | Fait |
| 1 | Comptes : code par e-mail, rôles, entreprises, réparateurs | Fait |
| 2 | Demandes : statuts, journal, photos, vocaux, messages | Fait |
| 3 | Prix : offres, devis, marge, expiration | Fait |
| 4 | Terrain : acompte, affectation, preuves, devis complémentaire, validation | Fait |
| 5 | Argent : paiements manuels, factures, annulation, litiges, garantie | Fait |
| 6 | Automatismes : tâches planifiées, relances, indicateurs, sécurité | Fait |
| 7 | Diagnostic payant, déduit du devis accepté | Fait |
| 8 | Inscription des réparateurs par eux-mêmes, examen par l'administrateur | Fait |
| 9 | Barrières de sécurité, Docker, simulation, test de charge, CI/CD | Fait |

Les transitions de statut sont décrites dans
[docs/transitions-statut.md](docs/transitions-statut.md).

Restent hors de ces lots, prévus en version 2 par le cahier, le
paiement Mobile Money intégré, les factures PDF, les notifications et la notation des
réparateurs.
