#!/usr/bin/env sh
# Prépare la carte des itinéraires (OSRM) de la Côte d'Ivoire dans var/osrm.
# À relancer de temps en temps (une fois par mois) pour suivre les nouvelles routes.
# Besoin : Docker, ~2 Go de mémoire pendant la préparation, ~1 Go sur le disque.
set -eu

DOSSIER="$(cd "$(dirname "$0")/.." && pwd)/var/osrm"
IMAGE="ghcr.io/project-osrm/osrm-backend:v5.27.1"
SOURCE="https://download.geofabrik.de/africa/ivory-coast-latest.osm.pbf"

mkdir -p "$DOSSIER"
echo "Téléchargement de la carte OpenStreetMap de la Côte d'Ivoire…"
curl -fL --retry 3 -o "$DOSSIER/cote-divoire.osm.pbf" "$SOURCE"

# Profil voiture : le plus proche d'une moto en ville parmi ceux fournis par OSRM.
docker run --rm -v "$DOSSIER:/data" "$IMAGE" osrm-extract -p /opt/car.lua /data/cote-divoire.osm.pbf
docker run --rm -v "$DOSSIER:/data" "$IMAGE" osrm-partition /data/cote-divoire.osrm
docker run --rm -v "$DOSSIER:/data" "$IMAGE" osrm-customize /data/cote-divoire.osrm
rm -f "$DOSSIER/cote-divoire.osm.pbf"
echo "Carte prête dans $DOSSIER. Lancer : docker compose --profile itineraires up -d osrm"
