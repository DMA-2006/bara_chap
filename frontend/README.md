# BARA'CHAP — front (PWA)

Application web installable (PWA) de BARA'CHAP, pour les trois publics du back :
**clients** (mobile), **réparateurs** (mobile, réseau faible) et **équipe** (opérateurs et
administrateurs, ordinateur). Elle consomme l'API du back, dans le dossier `backend/` du même dépôt. Toutes les commandes se lancent depuis `frontend/`.

## Stack

| Rôle            | Choix                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Base            | React 19, TypeScript 7 (strict), Vite 8                                                              |
| PWA             | vite-plugin-pwa (Workbox) : manifeste, icônes générées depuis `public/icone-app.png`, service worker |
| Client API      | openapi-fetch, typé par `src/api/schema.d.ts` (généré depuis le contrat du back)                     |
| Données serveur | TanStack Query, cache gardé dans IndexedDB (relu hors ligne)                                         |
| Routage         | TanStack Router, routes dans `src/routes/`, découpage du code par espace                             |
| Formulaires     | react-hook-form + Zod                                                                                |
| UI              | Tailwind CSS 4, composants au format shadcn/ui, icônes Phosphor (interface) et 3D (illustrations)    |
| Hors ligne      | Dexie (IndexedDB) : file d'envoi avec `cle_envoi`                                                    |
| Tests           | Vitest + Testing Library + MSW, Playwright (bout en bout)                                            |
| Qualité         | oxlint, Prettier, `tsc`                                                                              |

## Démarrer

Prérequis : Node 22 ou plus. Le back doit tourner sur le port 8001 (voir `backend/README.md`).

```powershell
npm install
npm run dev          # http://localhost:5173
```

En développement, Vite relaie `/api` vers `http://127.0.0.1:8001` : aucun réglage CORS. Autre
adresse : `VITE_API_PROXY` dans `.env.local` (voir `.env.example`).

Les codes de vérification (inscription, mot de passe oublié) partent du compte d'envoi réglé
par l'administrateur dans **Équipe → E-mails** (`/equipe/courriel`, voir plus bas). Sans compte
réglé, en développement, ils arrivent dans la boîte Mailpit du back (<http://127.0.0.1:8026>)
ou s'affichent dans son terminal.

## Commandes

| Commande                         | Effet                                                            |
| -------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                    | Serveur de développement                                         |
| `npm run build`                  | Types puis build de production dans `dist/`                      |
| `npm run preview`                | Sert `dist/` sur le port 4173 (service worker actif)             |
| `npm run test`                   | Tests unitaires et de composants                                 |
| `npm run e2e`                    | Parcours Playwright sur un Android émulé (après `npm run build`) |
| `npm run lint`, `npm run format` | oxlint, Prettier                                                 |
| `npm run check`                  | Lint, format, types, tests, build : ce que vérifie la CI         |
| `npm run api:pull`               | Télécharge `openapi.json` depuis le back en développement        |
| `npm run api:types`              | Régénère `src/api/schema.d.ts`                                   |

La première fois, Playwright a besoin de son navigateur : `npx playwright install chromium`.

## Suivre l'API du back

Le contrat est versionné dans `openapi/openapi.json`. Après un changement du back :

```powershell
npm run api:pull     # le back doit tourner en mode dev (/openapi.json est coupé en production)
npm run api:types
npm run typecheck    # une route ou un champ modifié casse la compilation, pas la production
```

Le générateur vit dans `outils/openapi/`, avec son propre `package.json` : openapi-typescript
exige TypeScript 5, alors que le projet est en TypeScript 7.

## Organisation

```
src/
  main.tsx            démarrage : session, cache hors ligne, file d'envoi, routeur
  routes/             une route par fichier (TanStack Router)
    __root.tsx          bandeau réseau, invite de mise à jour, session expirée
    index.tsx           aiguillage selon le rôle
    connexion.tsx       e-mail et mot de passe
    inscription.tsx     création de compte : entreprise ou réparateur (?profil=reparateur)
    mot-de-passe-oublie.tsx  code par e-mail, puis nouveau mot de passe
    _connecte.tsx       mise en page des comptes connectés (vérifie la session)
    _connecte/          un espace par public : client, reparateur, equipe
  api/                client typé, erreurs, schéma généré
  fonctionnalites/    écrans et formulaires par domaine (connexion, …)
  composants/         composants partagés ; ui/ : boutons, champs (format shadcn/ui)
  lib/                session, cache, file d'envoi, formats, validation, photo
  test/               configuration des tests, faux back MSW
e2e/                  parcours Playwright
deploy/nginx.conf     service en production avec CSP stricte
```

## Design

Direction **v5** : « app iOS fun aux couleurs du logo ». Elle remplace la v4. Le site se lit
comme une application installée : peu de texte, des icônes colorées, de gros chiffres, et
personne ne se perd.

- **Jetons** (`src/index.css`) :
  - fond blanc cassé chaud (`background`), cartes blanches `rounded-2xl` (22 px ; `rounded-xl`
    vaut 14 px et `rounded-3xl` 28 px), filet chaud fin et ombre douce (`shadow-carte`,
    `shadow-flottant`, `shadow-rouge`) ;
  - rouge du logo `primary` (#E21B23), `primary-doux` (fond teinté) et `primary-fonce` (texte rouge
    lisible sur fond teinté) ;
  - dégradé signature **`bg-marque`** (rouge → corail → mandarine), sur **un seul grand bloc par
    écran** (widget héros, bouton central, radar) ; `texte-marque` pour un mot en dégradé ;
  - états `succes`, `info`, `attention`, `destructive`, avec leur texte foncé (`*-fonce`) pour les
    pastilles douces ;
  - animations `animate-apparition`, `animate-ressort`, `animate-fondu`, `animate-montee`,
    `animate-flotte`, et l'utilitaire `echelon` (les enfants apparaissent l'un après l'autre).
    Toutes sont coupées si `prefers-reduced-motion`.
- **Couleurs** : `teintes.ts` fournit les teintes iOS des tuiles (`marque`, `rouge`, `orange`,
  `jaune`, `vert`, `menthe`, `cyan`, `bleu`, `indigo`, `violet`, `rose`, `brun`, `gris`).
  `icones-metiers.ts` donne à chaque service son icône et sa couleur : `styleMetier(m)` →
  `{ icone, image, teinte, fond, couleur, doux }`. Les teintes trop claires sont assombries pour
  que l'icône blanche atteigne 3:1. Les variantes `couleur`/`texte` atteignent 4,5:1 sur blanc.
- **Icônes** : Phosphor uniquement, `fill` sur les tuiles colorées et pour l'onglet actif. La
  mascotte (`src/assets/logo-mascotte.png`) accueille l'utilisateur : bienvenue, états vides.

### Catalogue des composants

Chaque fichier documente son API en tête. `ui/` contient la base, `composants/` les pièces
partagées.

| Composant                                          | Rôle                                                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `ui/grand-titre` `GrandTitre`                      | En-tête iOS : « ‹ Retour » rouge, action à droite, grand titre 32 px, une phrase. `EnTetePage` l'utilise (API inchangée)             |
| `ui/liste-groupee` `ListeGroupee`, `LigneListe`    | Listes des Réglages iOS : tuile colorée, titre, sous-titre, valeur, chevron ; lien, `href` ou bouton                                 |
| `ui/feuille` `Feuille`                             | Feuille d'action (bottom sheet) sur `<dialog>` : monte du bas au téléphone, centrée sur ordinateur                                   |
| `ui/pastille` `Pastille`                           | État en pastille douce (`neutre`, `succes`, `info`, `attention`, `erreur`, `marque`). `BadgeStatut` et `PastilleUrgence` l'utilisent |
| `Widget`, `GrilleWidgets`                          | Tuiles de tableau de bord 1×1 ou 2×1 : icône, libellé, gros chiffre, mini graphique ; variante `marque` en dégradé                   |
| `TuileMetier`                                      | Icône du service, blanche sur carré coloré ; `taille` xs/sm/md/lg ; `choisie` ajoute un anneau rouge et une coche                    |
| `TuileIcone`                                       | Même tuile pour n'importe quelle icône Phosphor et une `teinte`                                                                      |
| `CocheAnimee`                                      | Confirmation : un rond vert en ressort, puis une coche qui se dessine                                                                |
| `CarteHero`                                        | Widget héros : dégradé `marque` par défaut, `encre` ou `clair`                                                                       |
| `ActionRonde`, `RangeeActions`                     | Actions rondes : blanc à icône rouge, translucide sur le héros, ou `plein` en dégradé                                                |
| `GraphiqueBarres`                                  | Barres rouges, la barre courante pleine ; elles « poussent » à l'apparition                                                          |
| `BarreRecherche`, `Avatar`, `ui/etat` (`EtatVide`) | Recherche en pilule blanche ; initiales en tons chauds ; état vide avec `mascotte` en option                                         |
| `ui/bouton` (`variantesBouton`)                    | `principal` rouge, `marque` dégradé, `doux` rouge clair, `contour`, `discret`, `sombre`, `clair`, `verre`, `danger`                  |

### Coque et guidage

- **Coque** (`src/composants/coque/`) :
  - au téléphone, une barre d'onglets iOS ancrée en bas : icône et libellé toujours visibles,
    onglet actif en rouge, l'action n°1 du mode dans un rond `bg-marque` au centre (client :
    « Exposer » ; prestataire : « Opportunités ») ;
  - une barre du haut légère avec le logo, la bascule de mode, « Aide » et l'avatar ;
  - sur ordinateur, une barre latérale façon iPadOS (tuiles colorées, rubriques).
  - `navigation.ts` décrit les onglets par mode, chacun avec sa `teinte`. Le client a « Pros »
    (`/client/prestataires`).
- **Guidage** (`src/fonctionnalites/guidage/`) :
  - `Bienvenue` : 3 cartes illustrées à faire glisser au premier lancement, selon le mode. On peut
    les passer. Elles sont mémorisées par compte et par mode ;
  - `Astuce` : une bulle affichée une seule fois. Celle du bouton central est branchée dans la
    coque ;
  - `FeuilleAide` : 5 réponses, un contact et « Revoir la présentation ». Le numéro de
    l'assistance est facultatif (`VITE_CONTACT_TELEPHONE`) ;
  - la mémoire est dans localStorage (`memoire.ts`). Le drapeau `barachap:guidage:desactive=1`
    coupe tout le guidage. `playwright.config.ts` le pose pour tous les parcours, sauf
    `e2e/guidage.spec.ts`.

## Choix à connaître

### Connexion

Trois pages publiques, dans le même cadre (`src/fonctionnalites/connexion/CadreAcces.tsx`) :

- **Créer un compte** (`/inscription`) : une question à la fois, numérotée (1/6, ou 1/8 pour un
  prestataire) : particulier ou entreprise, ce que l'on veut faire, identité, lieu, (services,
  paiement), code secret, code reçu par e-mail, puis l'écran de bienvenue. À l'étape du lieu,
  « Utiliser ma position » (`BoutonMaPosition`) remplit la commune ; sans GPS ou hors du pays, on
  choisit dans la liste. Si l'adresse a déjà un compte, la vérification connecte directement.
- **Se connecter** (`/connexion`) : adresse e-mail et mot de passe.
- **Mot de passe oublié** (`/mot-de-passe-oublie`) : un code par e-mail, puis le nouveau mot de
  passe ; on est connecté aussitôt.

Le mot de passe suit la règle du back : 8 caractères au moins, une lettre et un chiffre.

Le back donne un jeton Bearer valable 30 jours, sans cookie. Le front le garde dans IndexedDB
(`src/lib/session.ts`). Une faille XSS permettrait de le lire : la protection est la **CSP
stricte** de `deploy/nginx.conf`. N'ajoutez aucun script externe, ni script en ligne.

Une réponse 401 efface le compte du téléphone et renvoie à la connexion. La déconnexion
efface le jeton, le cache et la file d'envoi.

### Erreurs

Le back répond `{"detail", "code"}`. Le front se fie au **`code`** : `src/api/erreurs.ts`
traduit les codes à reformuler, sinon il affiche `detail`. Les erreurs de validation (422)
deviennent `donnees_invalides`, avec le message de chaque champ.

### Réseau faible et hors ligne

- **Lecture** : TanStack Query garde dans IndexedDB les données vues dans la journée. Elles
  restent lisibles sans réseau.
- **Écriture** : `src/lib/file-envoi.ts`. Une création (demande, message, photo, note
  vocale) passe par `mettreEnFile()`, qui lui donne sa `cle_envoi`, puis par la file. Elle
  repart au démarrage, au retour du réseau, au retour au premier plan et toutes les 30
  secondes. Le back reconnaît une clé déjà reçue : aucun doublon. Un refus métier (4xx)
  reste affiché comme « refusé » et ne bloque pas les envois suivants.
- **Envois liés** : une photo ou un lieu ne peut partir qu'avec l'identifiant de sa demande,
  attribué par le serveur. Ils sont mis en file avec `parent` (la `cle_envoi` de la demande)
  et un chemin contenant `{parent}`, remplacé dès que la demande est créée. Une demande
  refusée entraîne le refus de ses fichiers ; la retirer retire aussi ses fichiers.
- Les fichiers en attente sont gardés en octets (`ArrayBuffer`), pas en `Blob` : certaines
  versions de Safari iOS conservent mal les `Blob` dans IndexedDB.
- Pas de Background Sync : l'API n'existe pas sur iOS.
- Le service worker ne met jamais en cache les réponses de `/api` : elles sont propres à
  chaque compte.

### Photos

`compresserPhoto()` réduit les photos à environ 1 Mo et 1 600 px avant l'envoi. Le worker de
la bibliothèque est désactivé : il se charge depuis un CDN, ce que la CSP refuse.

### Note vocale et position

- `src/lib/enregistreur.ts` : micro du téléphone (MediaRecorder), 2 minutes au plus. Chrome
  Android produit du WebM/Opus, Safari iOS du MP4 : le back accepte les deux.
- `src/lib/geo/usePosition.ts` : position GPS, partagée entre les écrans et gardée pour la
  session. Le back refuse une position hors de Côte d'Ivoire (`position_hors_pays`).
- Micro et position demandent HTTPS (ou `localhost`) : en production, le site doit être
  servi en HTTPS, sinon ces boutons ne fonctionnent pas.

### Géolocalisation et cartes

Tout se passe **dans l'application** : aucun lien vers Google Maps, Waze ou Plans.

- `src/lib/geo/` : position, distance et cap, Plus Code, boussole, commune la plus proche.
- `src/composants/carte/` : `CarteIntegree` (Leaflet, chargé à la demande), `ChoixPosition`
  (épingle à poser), `Itineraire` (distance et direction), `FeuilleCommunes`,
  `EtiquettePlusCode`. Chaque fichier documente son API en tête.
- `src/fonctionnalites/annuaire/radar/` : le radar (`/client/prestataires/radar`). Sans `rayon`
  dans l'adresse il balaie, avec il montre les résultats. `CarteRadar` est la vraie carte sous
  un cercle fixe : elle zoome (pays, quartier, puis 1, 3, 5, 10 km, ville) et pose les pros.
- Fond OpenStreetMap, modifiable par `VITE_TUILES_URL`. La CSP de `deploy/nginx.conf` autorise
  `https://tile.openstreetmap.org` dans `img-src` : à changer en même temps que l'URL.
- Les tuiles ne sont pas gardées hors ligne : un service worker qui les télécharge demanderait
  d'ouvrir aussi `connect-src`.

### Mises à jour

Une nouvelle version s'annonce par une invite « Recharger ». Elle n'est jamais imposée, pour
ne pas perdre un formulaire en cours.

## Production

```powershell
npm ci
npm run build
```

Servir `dist/` derrière Nginx, avec l'API relayée sous la même origine : voir
`deploy/nginx.conf` (CSP, cache, en-têtes). Si l'API est sur une autre origine, définir
`VITE_API_URL` au build et ajouter l'adresse du front à `CORS_ORIGINES` dans le back.

## Points connus

- `npm audit` signale 4 failles modérées dans `glob` et `minimatch`, via `workbox-build`.
  Elles ne servent qu'au build et ne sont pas livrées au navigateur. Le seul correctif
  proposé revient à une version plus ancienne de `vite-plugin-pwa` : à revoir à sa
  prochaine version.

## À construire

**Fait — espace client, demandes** (`src/fonctionnalites/demandes/`) : liste des demandes
(avec celles qui attendent le réseau), création (métier, urgence, description, photos,
note vocale, commune, lieu par GPS ou adresse, contact sur place), détail (statut expliqué,
fichiers, lieu, messages avec BARA'CHAP, annulation).

**Fait — espace équipe, devis** (`src/fonctionnalites/equipe/`, opérateur et admin) : file de
travail par étape (`/equipe?file=nouvelles|etude|devis|refus|toutes`), dossier (panne, lieu,
contact, fichiers, échanges avec le client), prise en charge, consultation de réparateurs
(validés du métier, ceux de la commune d'abord, texte réécrit, fichiers partagés au choix),
offres reçues, préparation du devis et envoi, retrait avec motif, reprise après refus.
Le prix client est simulé par le back à chaque saisie (`/devis/simulation`, 400 ms après la
dernière touche) : frais, marge, acompte et minimum ne sont jamais recalculés dans le front.
Sous la marge minimale, l'envoi est bloqué, sauf pour un admin avec un motif de dérogation.
Ces écrans travaillent en ligne (pas de file d'envoi) : ils sont faits pour un poste de bureau.

**Fait — espace réparateur** (`src/fonctionnalites/reparateur/`) : inscription par
« Créer un compte » (choix « Réparateur », ou lien « Devenir réparateur » de l'accueil, `/inscription?profil=reparateur`),
dossier (photo, pièce d'identité, preuves, référence, envoi pour examen, refus motivé) ; tant
que le compte n'est pas validé, toutes ses pages montrent ce dossier. Une fois validé : prix
demandés (main-d'œuvre, matériaux, délai ; corriger ou renoncer), visites de diagnostic,
missions (itinéraire, appel du contact, photos avant → démarrer → photos après → terminer,
reçus de matériaux, travail en plus, blocage signalé, retours sous garantie), messages de
BARA'CHAP, paiements.

Sur le chantier, tout passe par la file d'envoi et s'affiche tout de suite, réseau ou pas :
photos, démarrer, terminer, travail en plus. La file garde l'ordre (photos « avant » avant le
démarrage), et le back ignore un geste reçu deux fois (`sansCle` dans `mettreEnFile` : ces
routes refusent un champ `cle_envoi`). Les documents du dossier passent aussi par la file. Le
prix d'une consultation, lui, part en ligne : il doit être accepté ou refusé tout de suite.

**Fait — devis côté client** (`SectionDevis`, en tête du détail d'une demande) : le devis à
examiner (prix, acompte, mention, échéance), accepter après confirmation du montant, ou refuser
avec un motif facultatif ; puis l'acompte qui reste à verser et les paiements reçus. Accepter
et refuser partent en ligne : le client sait tout de suite si sa réponse est prise. Après
l'accord, le back laisse la demande en `DEVIS_ENVOYE` jusqu'à l'acompte ; l'écran l'affiche
« Devis accepté ». Le travail en plus signalé pendant les travaux s'accepte au même endroit.

**Fait — acompte et affectation côté équipe** (`SectionPaiements`, `SectionAffectation`) :
l'acompte demandé, reçu et restant ; un administrateur enregistre un versement du client
(montant proposé, moyen, référence de la transaction, frais) ou annule une saisie avec un
motif ; les autres rôles voient ce qui manque. Un acompte complet fait passer la demande à
« acceptée ». Ensuite, la liste de ce que le back exige avant d'affecter (acompte, lieu et
contact, réparateur validé et actif, photo du réparateur, que l'administrateur peut ajouter
sur place), le créneau à l'heure d'Abidjan (`src/lib/creneau.ts`, UTC+0) et « Affecter ».
Une fois affecté : changer le créneau, ou retirer le réparateur avec un motif ; on choisit
alors un remplaçant parmi les prix reçus ou on en consulte un autre, avec un motif de
dérogation (administrateur) si sa marge est sous le minimum.

**Fait — travaux côté client** (`SectionTravaux`, en tête du détail d'une demande) : dès
l'affectation, le réparateur attendu (photo, nom, créneau) ; une fois les travaux terminés,
les photos avant et après, « Valider les travaux » après confirmation, ou « Signaler un
problème » avec un motif (litige, lu par BARA'CHAP seulement, possible aussi avant la fin), et
l'échéance au-delà de laquelle le back valide seul. Après validation : qui a validé, la fin
de la garantie, les pannes signalées depuis et « La panne est revenue » (retour sous garantie,
un seul ouvert à la fois). Ces réponses partent en ligne (`src/api/travaux-client.ts`).

**Fait — réseau de réparateurs côté équipe** (`src/fonctionnalites/equipe/reseau/`, rubrique
« Réparateurs » à côté de « Demandes ») : la liste par statut (d'abord « À examiner »), la
fiche (téléphone, numéro de paiement, métiers, communes, dates). Pour l'administrateur : le
dossier de candidature (référence à appeler, pièce d'identité et preuves ouvertes à la demande,
car le back note chaque ouverture ; ces images ne sont jamais rechargées par une décision), les
deux constats qui permettent de valider (contrat signé, identité vérifiée : des dates), puis
valider, refuser avec un motif que le candidat lira, suspendre ou réactiver. L'opérateur voit
la fiche, pas le dossier.

Le badge « Devis accepté » s'affiche aussi dans la liste des demandes du client
(`statutAffiche`) : le back garde la demande en « devis envoyé » jusqu'à l'acompte et ne donne
la date d'accord qu'au personnel.

**Page d'accueil** (`src/fonctionnalites/accueil/PageAccueil.tsx`, textes dans `contenu.ts`) :
en-tête (Se connecter, Créer un compte), bandeau principal en photo, métiers (une photo par
métier), offres Entreprises et Réparateurs, étapes, garanties, « Partout en Côte d'Ivoire »
(Abidjan et les villes de l'intérieur), appel final et pied de page. Une colonne au téléphone,
des grilles sur ordinateur. Les photos, libres de droits (Unsplash), sont en WebP dans
`src/assets/photos/` ; leurs auteurs sont cités dans [CREDITS.md](CREDITS.md). Un client connecté qui touche un métier arrive sur le
formulaire, métier déjà choisi (`/client/demandes/nouvelle?categorie=plomberie`) ; un visiteur,
sur « Créer un compte ».

**Envoi des e-mails** (`src/fonctionnalites/equipe/courriel/`, rubrique « E-mails » de l'équipe,
administrateurs seulement) : on choisit Gmail, Brevo ou un autre serveur, on saisit
l'identifiant et le mot de passe (pour Gmail, un mot de passe d'application ; la page explique
comment l'obtenir). Le back vérifie la connexion avant d'enregistrer et ne renvoie jamais le mot
de passe ; laissé vide, il garde celui déjà enregistré. Un bouton envoie ensuite un e-mail
d'essai.

**Identité visuelle** : rouge et crème du logo (`src/index.css`), composant `Logo`
(`src/composants/Logo.tsx`). Les images viennent du logo officiel, détouré sur fond
transparent dans `src/assets/` : `logo-barachap.png` (logo complet, accueil et connexion),
`logo-mascotte.png` et `logo-texte.png` (en-têtes), et `public/icone-app.png` (source des icônes de
l'application installée, régénérées à chaque `npm run build`).

**Essayer sur un téléphone** : `npm run dev:telephone` ouvre le serveur au réseau local
(adresse « Network » affichée, par exemple `http://192.168.1.5:5173`), le téléphone sur le même
Wi-Fi. Windows demande d'autoriser Node.js la première fois : accepter pour les réseaux privés.
Hors https, le navigateur coupe la position GPS et le micro (adresse à saisir, pas de note
vocale) ; le reste fonctionne. Les codes de vérification se lisent sur l'ordinateur, dans Mailpit.

Suite logique, dans l'ordre du parcours d'une demande :

1. Équipe : lire les fils avec les réparateurs, trancher les litiges, planifier les retours
   sous garantie.
2. Client : factures.
3. Équipe : paiements des réparateurs, factures, indicateurs.
