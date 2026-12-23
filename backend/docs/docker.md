# Docker : la démonstration complète

`compose.demo.yaml` démarre le projet en entier, avec des **données inventées**. Elle est
indépendante de la base de développement (`docker-compose.yml`, port 5434) : autre nom de
projet, autres volumes, rien n'est partagé.

| Service | Rôle |
|---|---|
| `db` | PostgreSQL 16, **sans port publié** |
| `migration` | Crée les tables, puis le compte PostgreSQL limité `barachap_app`. S'arrête |
| `api` | L'API, avec le compte limité. Disponible sur <http://127.0.0.1:8002/docs> |
| `taches` | Les tâches planifiées (`python -m app.cli planifier`) |
| `simulation` | Charge les données inventées. À la demande, s'arrête |
| `charge` | Le test de charge (Locust). À la demande |

## Démarrer

Docker Desktop doit être lancé. Dans PowerShell, à la racine du projet :

```powershell
uv run python scripts/preparer_demo.py
docker compose -f compose.demo.yaml --env-file .env.demo up -d --build api taches
docker compose -f compose.demo.yaml --env-file .env.demo --profile outils run --rm simulation
```

1. La première commande crée `.env.demo` avec des secrets tirés au hasard. Le fichier existe
   déjà ? Rien n'est changé. Il n'est **jamais** envoyé sur GitHub.
2. La deuxième construit les images et démarre la base, la migration, l'API et les tâches. La
   première fois, compter quelques minutes.
3. La troisième charge les données : 20 clients, 12 réparateurs (9 validés, 3 dossiers à
   examiner), 56 demandes réparties sur **14 stades** (de « nouvelle » à « garantie »), avec
   photos, messages, devis et paiements.

Elle affiche les adresses e-mail pour se connecter. Ouvre <http://127.0.0.1:8002/docs>, demande un code
pour l'un d'eux, puis lis-le dans les journaux de l'API :

```powershell
docker compose -f compose.demo.yaml --env-file .env.demo logs -f api
```

Pour ne pas retaper les options, définis un raccourci pour la session :

```powershell
function demo { docker compose -f compose.demo.yaml --env-file .env.demo @args }
demo ps
demo logs -f api
```

## Les données de simulation

| Quoi | Détail |
|---|---|
| Comptes | `admin01@simulation.invalid`, `operateur01@simulation.invalid`, `clientNN@simulation.invalid`, `reparateurNN@simulation.invalid` (NN : 01, 02, …) |
| Réparateurs 1 à 9 | Validés, avec photo : on peut leur confier des travaux |
| Réparateurs 10 à 12 | Candidats : leur dossier est à examiner (`GET /api/v1/reparateurs?statut=a_examiner`) |
| Dossiers | 14 stades, répartis à tour de rôle : nouvelle, qualification, visite, devis envoyé, devis refusé, acceptée, affectée, en cours, preuves envoyées, validée, clôturée, annulée, litige, garantie |
| Documents | De vraies images, marquées « SIMULATION » |

Les données sont **identiques d'une fois à l'autre** (`--graine 2026`). Elles passent toutes par
les routes de l'API : les règles métier s'appliquent comme en vrai.

La commande **refuse** de tourner en production, ou sur une base qui a déjà des comptes.

Pour un jeu plus gros, ajoute les options à la fin de la commande :
`... run --rm simulation --demandes 200 --clients 50`.

## Le test de charge

```powershell
.\scripts\mesurer_charge.ps1 -CreerInstantane        # une fois
.\scripts\mesurer_charge.ps1 -Processus 2 -Utilisateurs 50
```

Il efface la base de la démonstration pour la remettre dans son état d'origine avant chaque
essai. Tout est expliqué dans [tests-de-charge.md](tests-de-charge.md). Le nombre de processus
de l'API se règle par `WEB_CONCURRENCY` (2 par défaut).

## Arrêter sans rien perdre

```powershell
demo stop      # met en pause ; `demo start` reprend avec les mêmes données
```

## Tout effacer et recommencer

```powershell
demo down -v
```

`-v` supprime aussi les volumes : base, documents, comptes de simulation. Sans `-v`, tu arrêtes
la pile et tu retrouves tout au redémarrage.

## Ce qui est volontairement différent d'une vraie production

| Démonstration | Production |
|---|---|
| `ENVIRONMENT=dev` : `/docs` ouvert, codes de connexion affichés dans les journaux (aucun e-mail ne part) | `prod` : documentation masquée, envoi refusé tant qu'aucun serveur SMTP n'est configuré |
| Limite générale de requêtes à 1 000 000 par minute (la simulation et la charge viennent d'une seule adresse) | 600 par minute et par visiteur |
| Pas de HTTPS | Un serveur frontal pose le HTTPS |
| Secrets dans `.env.demo` | Secrets dans un gestionnaire, un fichier par serveur |

La limite de **60 requêtes par minute sur la connexion** reste en place : elle ne gêne pas la
simulation, qui n'utilise pas les codes de connexion.

## L'image de production

```powershell
docker build --target api -t barachap-api .
```

`api` est l'image à déployer : ni tests, ni outils de simulation. L'image `outils` ajoute
seulement `simulation/` et les bibliothèques de test. Le pipeline publie l'image `api` sur
`ghcr.io` (voir `docs/ci-cd.md`).

## Problèmes fréquents

| Symptôme | Cause et remède |
|---|---|
| `variable is not set` | Lance d'abord `uv run python scripts/preparer_demo.py` |
| `password authentication failed` | `.env.demo` a changé après la création de la base. `demo down -v`, puis recommence |
| `port is already allocated` | Un autre programme utilise 8002. Mets `PORT_DEMO=8003` dans `.env.demo` |
| La simulation répond « La base a déjà des comptes » | Normal si elle a déjà tourné. `demo down -v` pour repartir de zéro |
| `api` redémarre sans cesse | `demo logs api` : le plus souvent un secret manquant ou invalide |
