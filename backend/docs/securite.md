# Sécurité

Ce document dit **ce qui protège quoi**, où le trouver dans le code, comment le régler et
comment le vérifier. La dernière partie liste ce qui n'est **pas** couvert.

## Les couches, de l'extérieur vers les données

| Couche | Ce qu'elle arrête | Code | Réglage | Test |
|---|---|---|---|---|
| Hôtes autorisés | Requêtes adressées à un nom de domaine inconnu | `app/main.py` | `HOTES_AUTORISES` | `tests/test_barrieres.py` |
| Origines (CORS) | Sites web non déclarés qui appellent l'API | `app/main.py` | `CORS_ORIGINES` | `tests/test_securite.py` |
| En-têtes | Page encadrée par un autre site, type deviné, retour en HTTP, cache de données personnelles | `app/core/entetes.py` | | `tests/test_barrieres.py` |
| Débit | Martèlement, essais de codes en série | `app/core/debit.py` | `LIMITE_REQUETES_PAR_MINUTE`, `LIMITE_CONNEXION_PAR_MINUTE` | `tests/test_barrieres.py` |
| Journal des refus | Attaque ou accès sans droit passant inaperçu | `app/core/journal.py` | | `tests/test_barrieres.py` |
| Taille des requêtes | Envoi énorme qui remplit la mémoire | `app/core/limites.py` | `TAILLE_MAX_REQUETE` | `tests/test_fichiers.py` |
| Connexion | Codes devinés, boîtes e-mail inondées de codes | `app/modules/auth/service.py` | `OTP_*` | `tests/test_securite.py` |
| Mots de passe | Essais en série, empreintes volées, comptes devinés | `app/core/securite.py`, `app/modules/auth/service.py` | `CONNEXION_*` | `tests/test_mot_de_passe.py` |
| Droits par rôle | Un compte qui sort de son rôle | `app/modules/auth/dependencies.py` | | `tests/test_droits.py` |
| Séparation des prix | Le client voit le prix du réparateur, et inversement (RG7) | schémas par rôle | | `tests/test_fuites_prix.py` |
| Fichiers | Faux fichiers, métadonnées, GPS caché des photos | `app/core/fichiers.py` | | `tests/test_fichiers.py` |
| Chiffrement | Disque ou sauvegarde volés : documents des réparateurs | `app/core/stockage.py` | `CLE_CHIFFREMENT` | `tests/test_chiffrement.py` |
| Journal des consultations | Un administrateur qui ouvre un dossier sans trace | `app/modules/reparateurs/donnees.py` | | `tests/test_donnees_reparateurs.py` |
| Base | Application compromise qui réécrit le schéma, les factures ou le journal | `app/core/role_application.py` | rôle `barachap_app` | `tests/test_role_application.py` |
| Délais sur la base | Une requête ou une transaction qui bloque tout | `app/core/database.py` | `DB_DELAI_REQUETE_MS`, `DB_POOL_*` | `tests/test_barrieres.py` |

## Le débit

Chaque visiteur (adresse IPv4, ou réseau /64 en IPv6) dispose d'une réserve de requêtes :

- **600 par minute** pour toute l'API (`LIMITE_REQUETES_PAR_MINUTE`). C'est large exprès : en
  réseau mobile, beaucoup d'abonnés partagent la même adresse.
- **60 par minute** de plus sur `/api/v1/auth/` (`LIMITE_CONNEXION_PAR_MINUTE`), où se jouent
  les essais de codes.
- `/api/v1/health` n'est jamais limité : la surveillance doit pouvoir poser sa question.

Au-delà : réponse **429** `trop_de_requetes`, avec `Retry-After` en secondes. Chaque processus de
l'API a ses propres compteurs, remis à zéro au redémarrage. Les limites des codes de connexion, elles,
sont en base et valent pour tous les processus.

**Derrière un serveur frontal**, il faut qu'uvicorn lise la vraie adresse du visiteur
(`--forwarded-allow-ips`, voir `docs/mise-en-production.md`). Sinon tous les visiteurs
partagent celle du serveur frontal et se bloquent entre eux.

## Le journal des refus

Chaque réponse 401, 403, 413 ou 429 laisse une ligne dans les journaux, au niveau
`WARNING`, sous le nom `barachap.securite` :

```text
Refus 403 GET '/api/v1/admin/consultations' visiteur 3f9a1c07be52
```

Le visiteur est une **empreinte** de son adresse, la même d'une ligne à l'autre. Il n'y a ni jeton,
ni adresse e-mail, ni numéro de téléphone, ni adresse IP, ni paramètres de la requête.

À surveiller : un même visiteur avec beaucoup de 401 (essais de jetons), de 403 (exploration
des routes) ou de 429 (martèlement).

## Les en-têtes

| En-tête | Effet |
|---|---|
| `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` | Une réponse de l'API ne charge ni n'exécute rien et ne peut pas être encadrée (sauf `/docs`, absent en production) |
| `X-Content-Type-Options: nosniff` | Le navigateur ne devine pas le type d'un fichier |
| `X-Frame-Options: DENY` | Aucune page ne peut afficher l'API dans un cadre |
| `Referrer-Policy: no-referrer` | Aucune adresse n'est transmise aux sites suivants |
| `Permissions-Policy` | Caméra, micro et localisation désactivés pour ces réponses |
| `Strict-Transport-Security` | Ajouté quand la requête est arrivée en HTTPS : plus de retour en HTTP |
| `Cache-Control: no-store` | Aucune donnée personnelle ni aucun jeton ne reste en cache |

## Les délais sur la base

- `statement_timeout` (30 s par défaut) : PostgreSQL interrompt une requête trop longue.
- `idle_in_transaction_session_timeout` (60 s) : une transaction oubliée libère ses verrous.
- Connexions par processus : 8, plus 8 en débordement (`DB_POOL_TAILLE`,
  `DB_POOL_DEBORDEMENT`). Avec 4 processus : 64 connexions au plus, pour les 100 que
  PostgreSQL accepte par défaut. **À respecter :** processus × (taille + débordement) +
  tâches planifiées < `max_connections`.
- Base saturée : après 10 s d'attente, réponse **503** `serveur_sature` avec `Retry-After`,
  jamais de détail technique.

## Les déploiements Docker

L'application tourne avec les protections suivantes (`Dockerfile`, `compose.demo.yaml`) :

- compte système sans droits (`uid 10001`), jamais `root` ;
- système de fichiers en lecture seule, sauf le dossier des documents et `/tmp` ;
- aucune capacité Linux (`cap_drop: ALL`), pas d'élévation de droits (`no-new-privileges`) ;
- la base **n'est pas publiée** : seuls les services du projet l'atteignent ;
- l'API est publiée sur `127.0.0.1` seulement ;
- l'application se connecte avec le **rôle limité** `barachap_app` ; seule la migration utilise
  le propriétaire des tables ;
- l'image n'embarque ni `.env` ni tests ni simulation (`.dockerignore` écarte tout par défaut) ;
- les secrets sont lus dans l'environnement, jamais écrits dans l'image.

## Les contrôles à chaque envoi

Le pipeline (`docs/ci-cd.md`) refuse un envoi qui introduit :

- une faille connue dans une bibliothèque (`pip-audit`) ;
- un secret dans le dépôt ou son historique (`gitleaks`) ;
- une écriture à risque dans le code (règles « S » de ruff : requêtes SQL construites à la main,
  `eval`, mots de passe en dur, etc.) ;
- un test qui échoue, dont ceux qui vérifient les droits de **chaque** route et l'absence de
  fuite de prix ;
- un écart entre les modèles et les migrations.

## Ce qui n'est PAS couvert

À savoir avant d'ouvrir au public :

| Sujet | Situation |
|---|---|
| Serveur SMTP | Il faut en configurer un : sans lui, en production, personne ne peut se connecter. Voir `docs/mise-en-production.md` |
| Boîte e-mail = clé du compte | Qui lit la boîte d'une personne peut ouvrir son compte. Les administrateurs doivent protéger leur messagerie par une double authentification |
| Téléphone non vérifié | Il est déclaré à l'inscription, pas confirmé : ne pas s'en servir comme preuve d'identité (c'est un contact, et la cible des relances) |
| Attaque massive (DDoS) | Les limites en mémoire ralentissent un abus isolé. Contre une attaque de grande ampleur, il faut une protection devant le serveur (hébergeur, CDN) |
| HTTPS | À poser devant l'API (serveur frontal). L'application ne fait pas le chiffrement du transport |
| Rotation de `CLE_CHIFFREMENT` | Impossible pour l'instant : aucune commande ne rechiffre les fichiers |
| Authentification forte des administrateurs | Un code par e-mail, comme tout le monde. Une seconde preuve serait un ajout utile |
| Test d'intrusion | Aucun n'a été fait par un tiers. À prévoir avant le lancement |
| Sauvegardes | À planifier et à chiffrer. Voir `docs/mise-en-production.md` |
| Données personnelles | Le cadre légal (ARTCI) reste à vérifier avec un juriste |
| Contenu des notes vocales | Non nettoyé : voir `docs/mise-en-production.md` |

## Signaler une faille

Pas de procédure publique pour l'instant. Tant que le projet n'est pas ouvert, écrire
directement à l'équipe plutôt que d'ouvrir un ticket public.
