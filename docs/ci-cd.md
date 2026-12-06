# Intégration et livraison continues

Le fichier est `.github/workflows/ci-cd.yml`. Il se déclenche à **chaque envoi** (toutes les
branches), à chaque demande de fusion, et à chaque étiquette `v*`.

## Les travaux

```text
envoi ─┬─ qualite ───────────┬─ demonstration ─┐
       ├─ tests              │                 ├─ livraison (main et v* seulement)
       └─ securite           │                 │
                             └─────────────────┘
```

| Travail | Ce qu'il fait | Durée visée |
|---|---|---|
| `qualite` | `ruff check` (style et règles de sécurité « S ») et `ruff format --check` | 1 min |
| `tests` | PostgreSQL 16 jetable, migrations, `alembic check`, les 1 300 tests et plus | 20 à 30 min |
| `securite` | `pip-audit` sur les bibliothèques verrouillées, `gitleaks` sur tout l'historique | 2 min |
| `demonstration` | Construit les images, démarre la pile Docker, charge la simulation, lance un test de charge de 45 s | 5 à 8 min |
| `livraison` | Construit l'image de production et l'envoie sur `ghcr.io` | 3 min |

`livraison` ne démarre que si **tous les autres ont réussi**, et seulement pour une branche
`main` ou une étiquette `v*`.

## La livraison

L'image est publiée sur le registre de GitHub : `ghcr.io/<propriétaire>/<dépôt>`, en minuscules.

| Déclencheur | Étiquettes de l'image |
|---|---|
| envoi sur `main` | `latest` et le numéro du commit |
| étiquette `v1.2.0` | `v1.2.0` et le numéro du commit |

**Le déploiement sur un serveur n'est pas automatisé**, car aucun hébergeur n'est choisi.
Quand il le sera, il suffira d'ajouter un dernier travail qui se connecte au serveur et y
tire la nouvelle image (`docker compose pull && docker compose up -d`), avec les secrets
stockés dans GitHub (Settings, Secrets and variables, Actions).

Pour publier une version :

```bash
git tag v0.1.0
git push origin v0.1.0
```

## Ce que le pipeline ne sait pas faire sans toi

- **Protéger `main`** : dans GitHub, Settings, Branches, ajouter une règle sur `main` qui
  exige la réussite de `qualite`, `tests`, `securite` et `demonstration` avant toute fusion.
  Sans cela, rien n'empêche d'envoyer du code cassé directement sur `main`.
- **Rendre l'image privée ou publique** : par défaut, une image d'un dépôt privé est privée.
- **Les secrets du déploiement**, quand il existera.

## Les secrets du pipeline

Aucun secret n'est stocké dans le dépôt. Les tests tirent au hasard leur propre clé et leur
propre base à chaque exécution, et la démonstration génère son `.env.demo`
(`scripts/preparer_demo.py`). Le seul jeton utilisé est celui que GitHub fournit
automatiquement pour publier l'image, limité à ce travail.

## Lancer les mêmes contrôles chez soi

```powershell
uv run ruff check .
uv run ruff format --check .
uv run pytest -q
uv export --locked --no-dev --format requirements-txt -o dependances.txt
uvx pip-audit --disable-pip -r dependances.txt
```

## Mises à jour automatiques

`.github/dependabot.yml` propose chaque semaine des mises à jour des bibliothèques, des
actions du pipeline et de l'image Python. Chacune déclenche le pipeline : on ne fusionne que ce
qui passe. Les changements de version majeure de Python se décident à la main.

## Si le pipeline échoue

| Travail rouge | Cause fréquente | Que faire |
|---|---|---|
| `qualite` | Style ou règle « S » | Lancer `uv run ruff check . --fix` et `uv run ruff format .` |
| `tests` | Un test échoue | Lire la ligne `FAILED` du journal, relancer ce test chez soi |
| `securite`, `pip-audit` | Une bibliothèque a une faille publiée | Monter sa version dans `pyproject.toml`, puis `uv lock` |
| `securite`, `gitleaks` | Un secret ressemble à une clé | S'il est vrai : le **changer** (le retirer du dépôt ne suffit pas, il reste dans l'historique) |
| `demonstration` | Image qui ne démarre pas, simulation refusée par une règle | Lire « Journaux en cas d'échec », en fin de travail |
