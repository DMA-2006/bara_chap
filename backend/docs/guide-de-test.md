# Guide de test à la main

Tout se fait sur <http://127.0.0.1:8001/docs>, l'API démarrée (voir le README).

## Avant de commencer

### Trois onglets, trois personnes

Ouvre trois onglets sur `/docs`. Chacun garde sa propre connexion.

| Onglet | Rôle | Adresse e-mail | Téléphone (contact) |
|---|---|---|---|
| **ADMIN** | l'équipe BARA'CHAP | l'adresse de ton administrateur | le tien |
| **CLIENT** | Awa Koné | `awa.kone@exemple.ci` | `0700000003` |
| **RÉPARATEUR** | Yao Kouassi, plomberie, Cocody | `yao.kouassi@exemple.ci` | `0500000002` |

L'adresse identifie le compte et reçoit le code. Le téléphone n'est qu'un contact, demandé à
l'inscription (il n'est pas vérifié). Sans serveur SMTP configuré, le code ne part pas par
e-mail : il s'affiche dans le terminal du serveur. Avec la boîte Mailpit de `docker compose`
(`SMTP_HOTE=127.0.0.1`, `SMTP_PORT=1026`, `SMTP_SECURITE=aucune` dans `.env`), il arrive sur
<http://127.0.0.1:8026>.

Dans chaque onglet :

1. `POST /api/v1/auth/connexion` avec `{"email": "L_ADRESSE", "mot_de_passe": "LE_MOT_DE_PASSE"}`.
2. Copie la valeur de `jeton`, clique **Authorize** en haut, colle, valide.

Un compte sans mot de passe (créé par un administrateur, par exemple) en choisit un avec
« mot de passe oublié » : `POST /api/v1/auth/code` avec `{"email": "L_ADRESSE"}`, lis le code
à 6 chiffres sur <http://127.0.0.1:8026> (ou dans le terminal du serveur), puis
`POST /api/v1/auth/mot-de-passe` avec `{"email", "code", "mot_de_passe"}`.

Un compte qui n'existe pas encore (le client Awa, par exemple) vérifie d'abord son adresse :
`POST /api/v1/auth/code`, puis `POST /api/v1/auth/verifier` avec `{"email", "code"}`. La
réponse contient un `jeton_inscription` : envoie-le à `POST /api/v1/auth/inscription` avec
`{"jeton_inscription": "COLLE_ICI", "nom": "Awa Koné", "telephone": "0700000003",
"mot_de_passe": "Lagune2026", "entreprise": {…}}`. Yao, lui, est créé par l'administrateur
(`POST /api/v1/admin/reparateurs`), qui indique `email` et `telephone`.

Si tu recharges un onglet (F5), il faut recoller le jeton : garde les trois dans un bloc-notes.

### Comment utiliser une route

- Clique la route, puis **Try it out**, puis **Execute**.
- **Remplace tout** le texte proposé par celui du guide. Ne garde aucun `"string"`.
- `{demande_id}` et les autres cases se remplissent avec les identifiants notés en route.
- `cle_envoi` évite les doublons : **change-la à chaque nouvel envoi** (augmente le dernier
  chiffre). Avec une clé déjà utilisée, tu récupères l'ancien enregistrement.
- `reference_externe` (la référence du paiement) doit aussi changer à chaque paiement.
- Les heures s'écrivent `2026-12-03T14:30:00Z`. C'est l'heure d'Abidjan. Mets la date du jour.

### Fiche à remplir au fur et à mesure

```text
ID_REPARATEUR =
ID_DEMANDE =
ID_DIAGNOSTIC =
ID_OFFRE =
ID_DEVIS =
ID_INTERVENTION =
```

## Étape 0 : préparation (onglet ADMIN)

- [ ] `GET /api/v1/reparateurs` : note l'`id` de Yao dans `ID_REPARATEUR`.
- [ ] `PUT /api/v1/admin/reparateurs/{reparateur_id}/photo` : choisis une image JPEG ou PNG de
  moins de 5 Mo. Attendu : `"a_une_photo": true`.
- [ ] `PUT /api/v1/admin/parametres/{cle}`, `cle` = `diagnostic_prix_client` :
  `{"valeur": 5000}`
- [ ] La même route, `cle` = `diagnostic_part_reparateur` : `{"valeur": 3000}`

5 000 F et 3 000 F sont des **valeurs d'essai**, pas tes prix.

## Scénario A : tout se passe bien

Diagnostic, devis accepté, travaux, facture, paiement du réparateur.

### A1. La demande et le diagnostic

- [ ] **CLIENT** `POST /api/v1/demandes`

  ```json
  {
    "cle_envoi": "11111111-1111-4111-8111-000000000001",
    "categorie": "plomberie",
    "urgence": "normale",
    "description": "Fuite sous l'évier de la cuisine",
    "commune": "cocody"
  }
  ```

  Attendu : 201, statut `NOUVELLE`. Note l'`id` dans `ID_DEMANDE`.
- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/prendre-en-charge` : `EN_QUALIFICATION`.
- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/diagnostics` : note `ID_DIAGNOSTIC`.
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/diagnostics/{diagnostic_id}/accepter`
- [ ] **CLIENT** `PUT /api/v1/demandes/{demande_id}/localisation`

  ```json
  {
    "adresse": "Rue des Jardins, 2e étage",
    "contact_nom": "Awa Koné",
    "contact_telephone": "0700000003"
  }
  ```

- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/offres` (consulter le réparateur) :
  note l'`id` de la réponse dans `ID_OFFRE`.

  ```json
  {
    "reparateur_id": "ID_REPARATEUR",
    "description": "Fuite sous l'évier, origine à trouver"
  }
  ```

### A2. La visite

Prépare ce texte. Mets un début **3 minutes après l'heure actuelle** :

```json
{
  "reparateur_id": "ID_REPARATEUR",
  "creneau_debut": "2026-12-03T14:30:00Z",
  "creneau_fin": "2026-12-03T16:30:00Z"
}
```

- [ ] **ADMIN** `POST .../diagnostics/{diagnostic_id}/planifier`. Attendu : **refus** 409
  `diagnostic_impaye`, car rien n'est payé.
- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/paiements`

  ```json
  {"objet": "acompte", "montant": 5000, "moyen": "wave", "reference_externe": "ESSAI-001"}
  ```

- [ ] **ADMIN** Relance `planifier`. Attendu : 200, statut `planifie`.
- [ ] **RÉPARATEUR** `GET /api/v1/moi/diagnostics` : la visite apparaît, avec l'adresse, mais
  **sans le prix payé par le client**. Si la demande a une position GPS, `lien_carte` ouvre
  l'itinéraire quand on le colle dans le navigateur ; sinon il vaut `null`.
- [ ] **RÉPARATEUR** `POST /api/v1/moi/diagnostics/{diagnostic_id}/realiser` **avant** l'heure.
  Attendu : 409 `visite_pas_commencee`.
- [ ] Attends l'heure du créneau, puis relance. Attendu : 200, statut `realise`.

### A3. Le devis

- [ ] **RÉPARATEUR** `PUT /api/v1/moi/offres/{offre_id}/prix`

  ```json
  {"prix_main_oeuvre": 15000, "prix_materiaux": 10000, "delai_heures": 24}
  ```

- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/devis` avec un prix trop bas. Attendu :
  409 `marge_insuffisante`, avec le minimum à demander.

  ```json
  {"offre_id": "ID_OFFRE", "prix_client": 26000}
  ```

- [ ] **ADMIN** La même route avec `"prix_client": 40000`. Attendu : 201. Note `ID_DEVIS`.
- [ ] **CLIENT** `GET /api/v1/demandes/{demande_id}/devis` : prix 40 000, acompte 16 000,
  **aucun prix du réparateur, aucune marge**.
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/devis/{devis_id}/accepter`
- [ ] **ADMIN** `GET /api/v1/demandes/{demande_id}/finances` : côté client, `du` 40 000 et
  `encaisse` 5 000. Le diagnostic est bien **déduit**.
- [ ] **ADMIN** `POST .../paiements` : le reste de l'acompte (16 000 − 5 000).

  ```json
  {"objet": "acompte", "montant": 11000, "moyen": "wave", "reference_externe": "ESSAI-002"}
  ```

### A4. Les travaux

- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/affecter` (début dans une heure)

  ```json
  {"creneau_debut": "2026-12-03T15:00:00Z", "creneau_fin": "2026-12-03T17:00:00Z"}
  ```

- [ ] **RÉPARATEUR** `GET /api/v1/moi/interventions` : note `ID_INTERVENTION`.
- [ ] **RÉPARATEUR** `POST /api/v1/moi/interventions/{intervention_id}/demarrer`. Attendu :
  **refus** 409 `photos_insuffisantes`.
- [ ] **RÉPARATEUR** `POST /api/v1/moi/interventions/{intervention_id}/photos`, **deux fois** :
  `phase` = `avant`, une image, et une `cle_envoi` différente à chaque fois
  (`22222222-2222-4222-8222-000000000001`, puis `...002`).
- [ ] **RÉPARATEUR** `.../demarrer` : cette fois, 200.
- [ ] **RÉPARATEUR** `.../photos` deux fois avec `phase` = `apres` (`...003`, `...004`).
- [ ] **RÉPARATEUR** `.../terminer`
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/valider` : la garantie de 30 jours démarre.

### A5. L'argent

L'ordre compte : la facture vient **avant** le solde.

- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/facture` : numéro `F-2026-…`.
- [ ] **ADMIN** `POST .../paiements` : le solde.

  ```json
  {"objet": "solde", "montant": 24000, "moyen": "wave", "reference_externe": "ESSAI-003"}
  ```

- [ ] **CLIENT** `GET /api/v1/demandes/{demande_id}/facture` : `reste_a_payer` 0.
- [ ] **RÉPARATEUR** `.../photos` avec `phase` = `justificatif` (`...005`) : note l'`id`
  de la réponse, c'est la preuve d'achat des matériaux.
- [ ] **ADMIN** `POST .../paiements` : les matériaux.

  ```json
  {
    "objet": "materiaux",
    "montant": 10000,
    "moyen": "wave",
    "reference_externe": "ESSAI-004",
    "reparateur_id": "ID_REPARATEUR",
    "justificatif_id": "ID_DE_LA_PHOTO_JUSTIFICATIF"
  }
  ```

- [ ] **ADMIN** `POST .../paiements` : la main-d'œuvre.

  ```json
  {
    "objet": "main_oeuvre",
    "montant": 15000,
    "moyen": "wave",
    "reference_externe": "ESSAI-005",
    "reparateur_id": "ID_REPARATEUR"
  }
  ```

- [ ] **ADMIN** `.../finances` : plus rien à payer ni à encaisser. La visite n'est pas payée
  en plus au réparateur, puisqu'il a obtenu les travaux.
- [ ] **RÉPARATEUR** `GET /api/v1/moi/paiements` : ses deux versements.

## Scénario B : le client refuse le devis

- [ ] Refais **A1 et A2** avec une nouvelle `cle_envoi` (`...000000000002`), la description
  « Chasse d'eau qui coule » et la référence de paiement `ESSAI-006`.
- [ ] Refais de A3 le prix du réparateur et le devis à 40 000.
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/devis/{devis_id}/refuser` :
  `{"motif": "Trop cher"}`
- [ ] **ADMIN** `.../finances` : le client doit 5 000 (déjà payés), le réparateur a 3 000
  à recevoir.
- [ ] **ADMIN** `.../paiements`

  ```json
  {
    "objet": "main_oeuvre",
    "montant": 3000,
    "moyen": "wave",
    "reference_externe": "ESSAI-007",
    "reparateur_id": "ID_REPARATEUR"
  }
  ```

## Scénario C : les protections

Chaque ligne **doit** être refusée.

- [ ] Un onglet sans jeton (bouton Authorize, puis Logout), `GET /api/v1/demandes` : 401.
  Recolle le jeton ensuite.
- [ ] **CLIENT** `GET /api/v1/reparateurs` : 403.
- [ ] **CLIENT** Sur une demande en cours, avant le début des travaux,
  `PUT .../localisation` avec la position de Paris (`"latitude": 48.85, "longitude": 2.35`) :
  422 `position_hors_pays`.
- [ ] **RÉPARATEUR** `GET /api/v1/demandes/{demande_id}/devis` : 403.

Et à vérifier à l'œil :

- [ ] **CLIENT** `GET .../devis` : jamais le prix du réparateur ni la marge.
- [ ] **RÉPARATEUR** `GET /api/v1/moi/offres` : jamais le prix demandé au client.

## Scénario D : annulations

### D1. Annuler tout de suite

- [ ] **CLIENT** Crée une demande (nouvelle `cle_envoi`).
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/annuler` : `{"motif": "Plus besoin"}`
- [ ] **CLIENT** `GET /api/v1/demandes/{demande_id}/annulation` : `montant_retenu` 0.

### D2. Annuler après l'acompte, puis rembourser

- [ ] Nouvelle demande, puis sans diagnostic : prise en charge, consultation, prix du
  réparateur (15 000 / 10 000), devis à 40 000, accord du client, acompte de 16 000.
- [ ] **CLIENT** `.../annuler` : `{"motif": "Changement de programme"}`
- [ ] **CLIENT** `.../annulation` : `a_rembourser` 16 000.
- [ ] **ADMIN** `.../paiements`

  ```json
  {"objet": "remboursement", "montant": 16000, "moyen": "wave", "reference_externe": "ESSAI-R1"}
  ```

- [ ] **ADMIN** `.../finances` : `trop_percu` revient à 0.

## Scénario E : litige puis garantie

- [ ] Nouvelle demande, sans diagnostic, comme en D2 jusqu'à l'acompte. Puis la
  localisation, l'affectation, et A4 **jusqu'à `terminer`** (nouvelles `cle_envoi` pour les
  photos). Ne valide pas.
- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/litige` : `{"motif": "Ça fuit encore"}`
- [ ] **CLIENT** `.../valider` : refus 409.
- [ ] **ADMIN** `POST /api/v1/demandes/{demande_id}/litige/trancher`

  ```json
  {"decision": "valider", "motif": "Vérifié sur place"}
  ```

- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/garantie` :
  `{"description": "La fuite est revenue"}`. Note l'`id` du retour.
- [ ] **ADMIN** `POST .../garantie/{retour_id}/planifier` (heures à venir)

  ```json
  {
    "consigne": "Reprendre le raccord",
    "creneau_debut": "2026-12-03T17:00:00Z",
    "creneau_fin": "2026-12-03T18:00:00Z"
  }
  ```

- [ ] **ADMIN** `POST .../garantie/{retour_id}/cloturer` :
  `{"resultat": "realise", "motif": "Raccord repris"}`

## Scénario F : messages, suivi, déconnexion

- [ ] **CLIENT** `POST /api/v1/demandes/{demande_id}/messages`

  ```json
  {"cle_envoi": "33333333-3333-4333-8333-000000000001", "contenu": "Merci pour le passage"}
  ```

- [ ] **ADMIN** La même route :

  ```json
  {
    "cle_envoi": "33333333-3333-4333-8333-000000000002",
    "contenu": "Avec plaisir",
    "canal": "client"
  }
  ```

- [ ] **CLIENT** `GET .../messages` : les deux messages, la réponse signée BARA'CHAP.
- [ ] **ADMIN** `GET /api/v1/demandes/{demande_id}/journal` : chaque changement de statut.
- [ ] **ADMIN** `GET /api/v1/admin/indicateurs` : le tableau de bord du mois.
- [ ] **ADMIN** `GET /api/v1/admin/a-payer` : ce qui reste dû aux réparateurs.
- [ ] **CLIENT** `POST /api/v1/auth/deconnexion`, puis `GET /api/v1/demandes` : 401.

## Scénario G : un réparateur s'inscrit

Ouvre un quatrième onglet, **CANDIDAT**, avec une adresse neuve : `ibrahim.traore@exemple.ci`.

### G1. L'inscription

- [ ] **CANDIDAT** `POST /api/v1/auth/code` avec `{"email": "ibrahim.traore@exemple.ci"}`, puis
  `/auth/verifier` avec l'adresse et le code. Attendu : un `jeton_inscription` (et pas de
  `jeton`).
- [ ] **CANDIDAT** `POST /api/v1/auth/inscription-reparateur`

  ```json
  {
    "jeton_inscription": "COLLE_ICI",
    "nom": "Ibrahim Traoré",
    "telephone": "0500000008",
    "metiers": ["plomberie"],
    "communes": ["cocody"],
    "numero_paiement": "0500000008",
    "reference_nom": "Mamadou Koné",
    "reference_telephone": "0700000012"
  }
  ```

  Colle le `jeton` reçu dans **Authorize**.
- [ ] **CANDIDAT** `GET /api/v1/moi/inscription` : statut `en_attente`, et `manques` liste la
  photo, la pièce d'identité et la preuve du métier.
- [ ] **CANDIDAT** `POST /api/v1/moi/inscription/envoyer` : refus 409 `dossier_incomplet`.

### G2. Les documents

- [ ] **CANDIDAT** `PUT /api/v1/moi/inscription/photo`, puis `.../piece-identite` : une image
  chacune.
- [ ] **CANDIDAT** `POST /api/v1/moi/inscription/preuves` : `cle_envoi` =
  `44444444-4444-4444-8444-000000000001`, `type` = `diplome`, une image.
- [ ] **CANDIDAT** `.../inscription/envoyer` : statut `a_examiner`.
- [ ] **CANDIDAT** `PATCH /api/v1/moi/inscription` : `{"communes": ["marcory"]}`. Attendu :
  refus 409 `dossier_en_examen`.

### G3. L'examen

- [ ] **ADMIN** `GET /api/v1/reparateurs` avec `statut` = `a_examiner` : note l'`id` du
  candidat.
- [ ] **ADMIN** `GET /api/v1/admin/reparateurs/{reparateur_id}/dossier` : les preuves (avec
  leur `id`) et la référence.
- [ ] **ADMIN** `GET .../piece-identite` et `GET .../preuves/{preuve_id}` : les images
  s'affichent.
- [ ] **ADMIN** `POST .../refuser` : `{"motif": "Pièce d'identité illisible"}`
- [ ] **CANDIDAT** `GET /api/v1/moi/inscription` : statut `refuse` et le motif.
- [ ] **CANDIDAT** Renvoie la pièce d'identité, puis `.../envoyer`.
- [ ] **ADMIN** `POST .../valider` : refus 409, le contrat et la vérification manquent.
- [ ] **ADMIN** `PATCH /api/v1/admin/reparateurs/{reparateur_id}`

  ```json
  {"contrat_signe_le": "2026-12-01", "identite_verifiee_le": "2026-12-01"}
  ```

- [ ] **ADMIN** `POST .../valider` : statut `valide`.
- [ ] **CANDIDAT** `GET /api/v1/moi/inscription` : `valide`.

### G4. La protection des données

- [ ] **ADMIN** `GET /api/v1/admin/consultations` : tes ouvertures du dossier, de la pièce
  d'identité et des preuves sont listées, avec ton nom et l'heure.
- [ ] **CANDIDAT** La même route : refus 403.

L'effacement des inscriptions abandonnées ne se voit qu'après 30 jours : les tests
automatiques le vérifient.

## Non couvert par ce guide

Complément de prix pendant les travaux, retenues sur un réparateur, relances d'impayés et
notes vocales. Les tests automatiques les couvrent ; ils peuvent être ajoutés ici.

## Quand tu as fini

Remets tes vrais montants de diagnostic, ou `0` pour le désactiver.

## Si ça bloque

| Réponse | Cause habituelle |
|---|---|
| 401 `non_authentifie` | Jeton non collé dans **Authorize**, ou onglet rechargé |
| 403 `acces_refuse` | Mauvais onglet pour cette action |
| 404 | Identifiant mal copié, ou d'un autre dossier |
| 409 | Une règle du métier : lis `detail`, souvent une étape manque |
| 422 | Texte mal rempli : un `"string"` resté, une virgule, une date passée |
| 429 | Trop de codes demandés : attends une minute (5 par heure au plus) |
