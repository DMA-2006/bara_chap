# BARA'CHAP

Plateforme de mise en relation pour les réparations et services, partout en Côte d'Ivoire :
on expose son besoin, BARA'CHAP le propose aux prestataires qui font ce service.

Un seul dépôt, deux applications :

| Dossier | Contenu | Pile | Documentation |
| --- | --- | --- | --- |
| [`backend/`](backend/) | API REST, base de données, tâches automatiques | Python 3.13, FastAPI, SQLAlchemy, Alembic, PostgreSQL (uv) | [`backend/README.md`](backend/README.md) |
| [`frontend/`](frontend/) | Application web installable (PWA) : clients, prestataires, équipe | React 19, TypeScript, Vite, Tailwind | [`frontend/README.md`](frontend/README.md) |

Chaque application a ses propres dépendances et se lance depuis son dossier.

## Démarrer en local

Terminal 1, le back (port 8001) :

```powershell
cd backend
docker compose up -d --wait        # PostgreSQL (5434) et boîte mail de dev (8026)
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8001
```

Terminal 2, le front (port 5173) :

```powershell
cd frontend
npm install
npm run dev                        # relaie /api vers http://127.0.0.1:8001
```

## Faire évoluer l'API

Après un changement du back, depuis `frontend/` (back lancé) :
`npm run api:pull` puis `npm run api:types` régénèrent les types TypeScript du client.

## Intégration continue

Dans [`.github/workflows/`](.github/workflows/) :

- `ci.yml` (« CI ») : style, tests, migrations et pile Docker du back ;
- `frontend.yml` (« Front ») : lint, format, types, tests, build et tests de bout en bout du front ;
- `securite.yml`, `livraison.yml`, `release.yml` : failles, secrets, publication de l'image du back.

Pour ouvrir les deux projets côte à côte dans VS Code : `barra_chap.code-workspace`.
