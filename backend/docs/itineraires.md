# Itinéraires par la route

La carte du suivi en direct et de « Y aller » trace le chemin **par la route**, comme un GPS, avec
la distance et le temps de trajet. Le calcul est fait par un serveur
[OSRM](https://project-osrm.org/) hébergé avec l'API, sur la carte OpenStreetMap de la Côte
d'Ivoire : les positions des clients et des réparateurs **ne quittent pas nos serveurs**.

## Mise en place

1. Préparer la carte (quelques minutes, ~2 Go de mémoire) :

   ```sh
   sh scripts/preparer_itineraires.sh
   ```

2. Démarrer le serveur :

   ```sh
   docker compose --profile itineraires up -d osrm
   ```

3. Dans `.env` de l'API : `OSRM_URL=http://127.0.0.1:5005` (en production, l'adresse interne du
   conteneur, par exemple `http://osrm:5000` ; jamais publié sur Internet).

Relancer l'étape 1 une fois par mois pour suivre les nouvelles routes.

## Sans serveur d'itinéraires

Si `OSRM_URL` est vide, ou si le serveur ne répond pas en 3 secondes, l'API rend un trait direct
et une estimation (vol d'oiseau × 1,3, à 20 km/h), marqués `approximatif`. L'écran l'indique
(« estimation ») au lieu de tomber en panne.

## Hypothèses à vérifier

- Temps de trajet : OSRM compte des routes dégagées ; on multiplie par **1,5** pour la circulation
  d'Abidjan (`FACTEUR_CIRCULATION` dans `app/modules/itineraires/service.py`). À ajuster avec les
  trajets réels des réparateurs.
- Profil « voiture » : les réparateurs à moto passent parfois plus vite dans les bouchons.
