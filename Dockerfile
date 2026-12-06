# Deux images :
#   api    : celle qu'on met en production (aucun outil de test ni de simulation) ;
#   outils : la même, plus de quoi charger les données de simulation.

FROM python:3.13-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

FROM base AS construction
COPY --from=ghcr.io/astral-sh/uv:0.10.11 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev

FROM construction AS construction-outils
RUN uv sync --locked

FROM base AS commun
# WEB_CONCURRENCY : nombre de processus de l'API (lu par uvicorn). Voir docs/tests-de-charge.md.
ENV PATH="/app/.venv/bin:$PATH" DOSSIER_STOCKAGE=/donnees/fichiers WEB_CONCURRENCY=2
# L'application ne tourne jamais en administrateur, et ne possède pas son propre code.
RUN useradd --system --uid 10001 --no-create-home barachap \
    && mkdir -p /donnees/fichiers /donnees/sorties \
    && chown -R barachap /donnees
COPY alembic.ini ./
COPY migrations ./migrations
COPY app ./app

FROM commun AS outils
COPY --from=construction-outils /app/.venv /app/.venv
COPY simulation ./simulation
USER barachap
# Un point d'entrée, pas une commande : « run simulation --demandes 28 » ajoute les options
# au lieu de remplacer tout le lancement.
ENTRYPOINT ["python", "-m", "simulation.charger"]

# En dernier : c'est l'image construite quand aucune n'est précisée.
FROM commun AS api
COPY --from=construction /app/.venv /app/.venv
USER barachap
EXPOSE 8001
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8001/api/v1/health', timeout=4)"]
# Derrière un serveur frontal, FORWARDED_ALLOW_IPS donne son adresse à uvicorn.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001", \
     "--proxy-headers", "--no-server-header"]
