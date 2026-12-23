# Intégration et livraison continues

Le pipeline est découpé en **quatre workflows**, dans `.github/workflows/`, qui apparaissent
chacun dans l'onglet Actions de GitHub. Un cinquième, « Dependabot Updates », est créé par
GitHub lui-même à partir de `.github/dependabot.yml`.

| Workflow | Fichier | Déclencheur | Rôle |
|---|---|---|---|
| **CI** | `ci.yml` | chaque envoi (toutes les branches), chaque demande de fusion | Style, tests, pile Docker |
| **Sécurité** | `securite.yml` | idem, et **chaque lundi à 6 h** (UTC) | Failles des bibliothèques, secrets oubliés |
| **Livraison** | `livraison.yml` | `CI` réussie sur `main` | Publie l'image `latest` |
| **Release** | `release.yml` | étiquette `v*` | Rejoue CI et Sécurité, publie l'image versionnée, crée la release GitHub |

```text
envoi ─┬─ CI ──────── qualite ─┬─ demonstration
       │              tests    │
       └─ Sécurité ─ bibliotheques, secrets

CI réussie sur main ──► Livraison ──► Sécurité du commit ──► image :latest
étiquette v* ─────────► Release ───► CI + Sécurité ────────► image :vX.Y.Z + release GitHub
```

## Les travaux

| Workflow, travail | Ce qu'il fait | Durée visée |
|---|---|---|
| CI, `qualite` | `ruff check` (style et règles de sécurité « S ») et `ruff format --check` | 1 min |
| CI, `tests` | PostgreSQL 16 jetable, migrations, `alembic check`, les 1 300 tests et plus | 20 à 30 min |
| CI, `demonstration` | Construit les images, démarre la pile Docker, charge la simulation, lance un test de charge de 45 s | 5 à 8 min |
| Sécurité, `bibliotheques` | `pip-audit` sur les bibliothèques verrouillées | 1 min |
| Sécurité, `secrets` | `gitleaks` sur tout l'historique | 1 min |
| Livraison, `publier` | Construit l'image de production et l'envoie sur `ghcr.io` | 3 min |
| Release, `publier` | Idem avec le numéro de version, puis crée la release GitHub (notes générées) | 3 min |

`Livraison` ne démarre que si `CI` a réussi sur `main`, et elle refait le contrôle de
sécurité du commit livré. `Release` rejoue `CI` et `Sécurité` : une étiquette posée sur un
commit qui n'a jamais été testé ne produit rien.

## La livraison

L'image est publiée sur le registre de GitHub : `ghcr.io/<propriétaire>/<dépôt>`, en minuscules.

| Déclencheur | Étiquettes de l'image |
|---|---|
| envoi sur `main` | `latest` et le numéro du commit |
| étiquette `v1.2.0` | `v1.2.0` et le numéro du commit |

**Le déploiement sur un serveur n'est pas automatisé**, car aucun hébergeur n'est choisi.
Quand il le sera, on ajoutera un workflow « Déploiement » qui se connecte au serveur et y
tire la nouvelle image (`docker compose pull && docker compose up -d`), avec les secrets
stockés dans GitHub (Settings, Secrets and variables, Actions).

Pour publier une version (une étiquette avec un tiret, comme `v1.0.0-rc1`, donne une
release marquée « pre-release ») :

```bash
git tag v0.1.0
git push origin v0.1.0
```

## Ce que le pipeline ne sait pas faire sans toi

- **Protéger `main`** : dans GitHub, Settings, Branches, ajouter une règle sur `main` qui
  exige la réussite des travaux de `CI` (« Style et règles de sécurité », « Tests et
  migrations », « Images Docker, simulation et charge ») et de `Sécurité` avant toute fusion.
  Sans cela, rien n'empêche d'envoyer du code cassé directement sur `main`.
- **Le workflow `Livraison` ne tourne que s'il est sur la branche par défaut** : GitHub lit
  les `workflow_run` depuis `main`. Tant que ces fichiers ne sont pas fusionnés dans `main`,
  la livraison ne se déclenche pas.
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
| CI, `qualite` | Style ou règle « S » | Lancer `uv run ruff check . --fix` et `uv run ruff format .` |
| CI, `tests` | Un test échoue | Lire la ligne `FAILED` du journal, relancer ce test chez soi |
| Sécurité, `bibliotheques` | Une bibliothèque a une faille publiée (peut arriver un lundi sans qu'on ait touché au code) | Monter sa version dans `pyproject.toml`, puis `uv lock` |
| Sécurité, `secrets` | Un secret ressemble à une clé | S'il est vrai : le **changer** (le retirer du dépôt ne suffit pas, il reste dans l'historique) |
| CI, `demonstration` | Image qui ne démarre pas, simulation refusée par une règle | Lire « Journaux en cas d'échec », en fin de travail |
| Release | Étiquette posée sur un commit rouge | Corriger, puis supprimer et reposer l'étiquette sur le bon commit |
