# Tests de charge

Ils répondent à une question : **combien de personnes l'API peut-elle servir en même temps, et
que se passe-t-il quand il y en a trop ?**

> **Lis d'abord la section « Ce que ces chiffres valent ».** Les mesures ci-dessous viennent
> d'un ordinateur portable chargé, avec la base et l'API dans Docker. Elles montrent le
> **comportement** du serveur ; elles ne donnent **pas** la capacité d'un vrai serveur.

## Ce qui est mesuré

Le scénario est `charge/locustfile.py` (outil [Locust](https://locust.io)). Des utilisateurs
simulés se connectent avec les comptes de la simulation et enchaînent des actions, avec 1 à 3
secondes de réflexion entre deux.

| Profil | Part | Ce qu'ils font |
|---|---|---|
| Client | 6 sur 10 | Lister ses demandes, ouvrir un dossier, lire messages et devis, créer une demande (rare) |
| Réparateur | 3 sur 10 | Ses offres, ses missions, ses paiements |
| Bureau | 1 sur 10 | La liste des demandes, celle des réparateurs, la santé |

Ce sont surtout des **lectures** : c'est la réalité d'une application où l'on consulte bien plus
qu'on ne crée. Les proportions sont une hypothèse, à revoir avec l'usage réel.

Le test **échoue** si plus de 1 % des requêtes sont en erreur ou si 95 % des réponses ne
sont pas arrivées en 1,5 s (`CHARGE_ECHECS_MAX`, `CHARGE_P95_MAX_MS`).

## Lancer un test

Prérequis : la démonstration Docker (voir [docker.md](docker.md)).

```powershell
# Une seule fois : base neuve, données de simulation, instantané de cette base
.\scripts\mesurer_charge.ps1 -CreerInstantane

# Ensuite, autant d'essais que voulu
.\scripts\mesurer_charge.ps1 -Processus 2 -Utilisateurs 50 -Secondes 60
```

Le script **remet la base dans le même état avant chaque essai** : sans cela, les demandes
créées par un essai alourdissent le suivant et les résultats ne se comparent plus. Il affiche
aussi un **étalon de vitesse** du processeur (voir plus bas), puis une ligne de résultat.

Pour l'interface web de Locust (courbes en direct) :

```powershell
docker compose -f compose.demo.yaml --env-file .env.demo --profile charge run --rm -p 8089:8089 charge
```

puis <http://127.0.0.1:8089>.

Un **test court** (10 utilisateurs, 45 secondes) tourne aussi à chaque envoi sur GitHub
([ci-cd.md](ci-cd.md)) : il ne mesure pas la capacité, il vérifie qu'un changement n'a pas
cassé la tenue de base.

## Résultats

### Une première série, sur un ordinateur portable

Machine : processeur à 4 cœurs, 1,9 GHz, 16 Go de mémoire (dont moins de 2 Go libres), partagés
avec l'éditeur, le navigateur et Docker Desktop. API avec **2 processus**.

| Utilisateurs simultanés | Requêtes en 60 s | Erreurs | 95 % des réponses en |
|---|---|---|---|
| 10 | 286 | 0 % | 0,27 s |
| 50 | 1 183 | 0 % | 1,7 s |
| 100 | 1 165 | 0 % | 5,4 s |
| 200 | 967 | 12,5 % | 22 s |
| 400 | 471 | 59,7 % | 37 s |

**Ce qu'on en retient, et qui ne dépend pas de la machine :**

1. **À faible charge, aucune erreur** et des réponses rapides.
2. **Le débit plafonne** (de l'ordre de 20 requêtes par seconde ici) : au-delà, ajouter des
   utilisateurs n'ajoute pas de requêtes servies, seulement de l'attente.
3. **La surcharge est refusée proprement.** Les erreurs des paliers à 200 et 400 utilisateurs
   sont **toutes des 503** (relevé complet : aucune 500, aucun délai dépassé). C'est la
   barrière « plus de connexion à la base disponible » ([securite.md](securite.md)) : après
   10 s d'attente, l'API répond `serveur_sature` avec `Retry-After`. Aucun plantage, aucune
   réponse mélangée : elle dit « réessayez » à ceux qu'elle ne peut pas servir.
4. **Rien ne fuit sous charge.** Après les essais, chaque client ne voit que ses propres
   demandes (vérifié sur les 20 comptes : 272 demandes créées par le test de charge, toutes
   chez leur auteur, aucune chez un autre).
5. **Le serveur répond de nouveau** une fois la charge arrêtée et l'arriéré de requêtes traité
   (la santé revient à 200).
6. **La route de santé échoue aussi sous saturation** (elle utilise la même base). À
   retenir pour l'hébergeur : ne pas redémarrer le conteneur au premier échec du contrôle,
   car redémarrer ne soulage pas un serveur surchargé. Le `Dockerfile` en tolère 5 de suite
   (75 s).

### Une seconde série, inutilisable

Refaite plus tard, la même mesure a donné des résultats **5 à 10 fois pires**, avec n'importe
quelle configuration (2 ou 4 processus, réservoir de connexions plus ou moins grand). La
cause n'était pas le code : au même moment, **une boucle Python de 3 millions d'itérations
prenait 3,7 s dans un conteneur et 6,2 à 7,8 s sur Windows**, alors qu'elle devrait prendre
une fraction de seconde. L'ordinateur était saturé par d'autres programmes, et même le
contrôle de santé de l'API mettait plusieurs secondes à démarrer.

**Conséquence : ne compare jamais deux séries faites dans des conditions différentes.** C'est
pourquoi le script affiche l'étalon de vitesse avant chaque essai.

## Ce que ces chiffres valent

| On peut en conclure | On ne peut PAS en conclure |
|---|---|
| Le comportement en surcharge (refus propres, pas de plantage) | Le nombre d'utilisateurs qu'un vrai serveur supportera |
| Les routes les plus coûteuses (voir ci-dessous) | Un engagement de performance |
| Qu'il n'y a pas de fuite entre comptes sous charge | La tenue sur plusieurs jours |

**Il faudra refaire la mesure sur le serveur choisi**, avec le même script, une fois
l'hébergeur connu. Ce que l'on cherchera alors : le nombre d'utilisateurs simultanés pour
lequel 95 % des réponses restent sous 1,5 s et où les erreurs restent sous 1 %.

## Les points faibles identifiés

Le nombre de requêtes SQL par appel, compté avec la base de simulation (il ne dépend pas de
la vitesse de la machine) :

| Route | Requêtes SQL | Commentaire |
|---|---|---|
| `GET /reparateurs` | 2 | |
| `GET /demandes/{id}` | 4 | |
| `GET /demandes` (bureau, 50 éléments) | 5 | Les relations sont chargées en lot |
| `GET /demandes` (client) | 6 | |
| `GET /demandes/{id}/messages` | 7 | |
| `GET /moi/offres` | 8 | |
| `GET /demandes/{id}/devis` | 11 | Les règles de marge lisent chaque paramètre à part |
| `GET /moi/interventions` | 25 pour 2 missions | **À améliorer** : une dizaine de requêtes par mission |
| `GET /moi/paiements` | 29 pour 1 dossier | **À améliorer** : le solde est recalculé dossier par dossier |

Les deux dernières sont les premières à ralentir quand un réparateur a beaucoup de missions.
Elles sont **correctes** (les tests de droits et de prix passent) mais **gourmandes**. Les
refaire en requêtes groupées est un chantier à part, à traiter avec soin car le solde
concerne de l'argent : il faut d'abord des tests qui figent les résultats actuels. Une
lecture groupée des paramètres a été essayée : elle n'a rien gagné et a été retirée.

## Régler le serveur d'après les mesures

| Réglage | Quand le changer |
|---|---|
| `WEB_CONCURRENCY` (processus de l'API) | Le processeur du serveur est saturé et il reste des cœurs libres. Environ 1 processus par cœur |
| `DB_POOL_TAILLE`, `DB_POOL_DEBORDEMENT` | Beaucoup de 503 `serveur_sature` alors que la base se repose. Rester sous `max_connections` : processus × (taille + débordement) |
| `DB_DELAI_REQUETE_MS` | Des requêtes légitimes sont interrompues (rare) |
| `LIMITE_REQUETES_PAR_MINUTE` | Des utilisateurs réels reçoivent des 429 : plusieurs personnes partagent une adresse |

Un seul réglage à la fois, un essai après chaque, sur la même base.
