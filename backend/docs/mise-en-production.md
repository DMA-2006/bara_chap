# Mise en production

Aucun hébergeur n'est encore choisi : les exemples de serveur frontal et de services sont à
adapter et à vérifier sur la machine réelle.

## Ce qui bloque encore le lancement

| Sujet | Pourquoi |
|---|---|
| **Compte d'envoi des e-mails** | Les codes d'inscription et de mot de passe oublié, les notifications **et les relances de paiement** partent par e-mail. Sans compte réglé (Équipe → E-mails, ou `SMTP_HOTE`), l'envoi est refusé en mode `prod` : personne ne peut s'inscrire et aucune relance ne part. Voir « E-mail des codes de connexion » plus bas |
| Factures | Ni TVA, ni avoir, ni PDF : modèle et fiscalité à valider avec un comptable |
| Données personnelles | Loi ivoirienne et démarches ARTCI à vérifier ; décider qui accède aux pièces d'identité et combien de temps les garder |
| Frais de paiement | Les demander au fournisseur et régler `frais_encaissement_taux`, `frais_reversement_taux` |

## Réglages du serveur (`.env`)

| Variable | Valeur |
|---|---|
| `ENVIRONMENT` | `prod` (documentation masquée, codes jamais écrits dans les journaux) |
| `SMTP_HOTE`, `SMTP_PORT`, `SMTP_SECURITE`, `SMTP_UTILISATEUR`, `SMTP_MOT_DE_PASSE` | Le serveur qui envoie les codes de connexion (voir plus bas). `SMTP_SECURITE=aucune` est refusé en production |
| `COURRIEL_EXPEDITEUR` | L'adresse d'expédition, sur un domaine dont on contrôle le DNS (voir plus bas) |
| `CONTACT_AIDE` | Où joindre l'équipe (200 caractères), affiché dans le bloc « Besoin d'aide ? » de chaque e-mail. Vide : le bloc n'apparaît pas |
| `SECRET_KEY` | Au moins 32 caractères aléatoires, propres à ce serveur |
| `CLE_CHIFFREMENT` | 32 octets en base64, propres à ce serveur (commande dans `.env.example`). Voir Sauvegardes |
| `DATABASE_URL` | Le rôle limité de l'application (voir plus bas) |
| `DATABASE_URL_MIGRATIONS` | Le propriétaire des tables |
| `CORS_ORIGINES` | Les sites du client web et du back-office, par exemple `https://app.exemple.ci,https://bureau.exemple.ci` |
| `HOTES_AUTORISES` | Le nom de domaine de l'API, par exemple `api.exemple.ci` : toute requête adressée à un autre nom est refusée |
| `DOSSIER_STOCKAGE` | Un dossier hors du code, sauvegardé |

Les limites de débit (`LIMITE_REQUETES_PAR_MINUTE`, `LIMITE_CONNEXION_PAR_MINUTE`) et les
réglages de la base (`DB_POOL_TAILLE`, `DB_POOL_DEBORDEMENT`, `DB_DELAI_REQUETE_MS`) ont des
valeurs par défaut raisonnables. Les ajuster d'après les mesures de
[tests-de-charge.md](tests-de-charge.md) ; le détail est dans [securite.md](securite.md).

Le fichier `.env` ne doit être lisible que par le compte qui fait tourner l'application.
`DATABASE_URL_MIGRATIONS` n'a pas besoin d'y rester : on peut la fournir seulement le temps
des migrations.

## Base de données

PostgreSQL 16, joignable seulement par le serveur de l'application.

```bash
uv sync --no-dev
uv run --no-dev alembic upgrade head
uv run --no-dev python -m app.cli preparer-role --nom barachap_app
uv run --no-dev python -m app.cli creer-admin --email prenom@exemple.ci --telephone 0700000000 --nom "Prénom Nom"
```

La commande demande le mot de passe de l'administrateur (ou le lit dans `MOT_DE_PASSE_COMPTE`).
Il se connecte ensuite avec son adresse et ce mot de passe.

## E-mail des codes de connexion

Les codes de connexion et les relances de paiement sont envoyés par SMTP
(`app/modules/auth/courriel.py`).

**Le plus simple : la page Équipe → E-mails**, réservée aux administrateurs. On y choisit Gmail,
Brevo ou un autre serveur, on saisit l'identifiant et le mot de passe une seule fois ; l'API
vérifie la connexion avant d'enregistrer, chiffre le mot de passe en base (`CLE_CHIFFREMENT`) et
propose un e-mail d'essai. Rien à écrire dans le `.env`. Les variables `SMTP_*` restent possibles
pour une installation automatisée ; le réglage fait dans l'application passe avant elles.

Pour Gmail, il faut une adresse dédiée (par exemple `barachap.ci@gmail.com`), la validation en
deux étapes activée, puis un **mot de passe d'application** créé sur
<https://myaccount.google.com/apppasswords>. C'est un bon départ tant qu'il n'y a pas de domaine ;
passer à Brevo et à une adresse du domaine dès qu'il existe. Un e-mail coûte rien ou presque, contrairement au SMS que le
fournisseur facture à chaque message. Il n'y a plus aucun envoi de SMS dans l'application. Les offres changent :
**vérifier les tarifs et les quotas à jour** avant de choisir.

| Option | À savoir |
|---|---|
| Service d'envoi (Brevo, Mailjet, Amazon SES, etc.) | Palier gratuit ou très peu cher, bonne remise en boîte de réception. À privilégier |
| Messagerie d'un hébergeur ou d'une entreprise | Marche, mais avec des plafonds d'envoi bas et une réputation moins bonne |
| Compte Gmail personnel | À éviter en production : plafond quotidien, mot de passe d'application, blocages possibles |

Pour que les codes n'atterrissent pas dans les indésirables :

1. Envoyer depuis une adresse de **son propre domaine** (`COURRIEL_EXPEDITEUR`), pas depuis
   une adresse gratuite.
2. Déclarer au service d'envoi les enregistrements **SPF et DKIM** de ce domaine (il les
   fournit), puis **DMARC**.
3. Tester l'arrivée chez les principaux fournisseurs (Gmail, Outlook, Yahoo) avant l'ouverture.

Un utilisateur qui ne reçoit rien doit pouvoir réessayer : une demande par minute, cinq par
heure. Prévoir de le dire dans l'application (« regardez aussi vos indésirables »).

Si le serveur SMTP est en panne, la demande de code répond `503 courriel_indisponible` et rien
n'est enregistré : l'utilisateur peut réessayer tout de suite.

Les notifications (nouvelle demande, devis, mission, travaux à valider) ne bloquent jamais
l'action : si l'envoi échoue, la tâche `envoyer-notifications` réessaie à chaque passe, et
abandonne après 5 échecs. Leur suivi est dans la table `notification` (`issue`, `echecs`).

Les comptes déjà créés avec un numéro de téléphone (base de développement) reçoivent par la
migration une adresse factice `a-renseigner-…@barachap.invalid`. Ils ne peuvent plus se
connecter : les recréer avec une vraie adresse.

`preparer-role` demande un mot de passe (16 caractères au moins), ou le lit dans la variable
`MOT_DE_PASSE_ROLE`. Le compte du propriétaire doit pouvoir créer des rôles.

**À relancer après chaque migration**, avec le même mot de passe.

Le rôle de l'application lit et écrit les données. Il ne peut ni modifier le schéma, ni
désactiver les protections, ni supprimer une facture, un paiement ou le journal des statuts.

## Avec Docker

Le `Dockerfile` produit l'image de production (`--target api`) : compte sans droits, aucun outil
de test. Le pipeline la publie sur `ghcr.io` à chaque fusion dans `main`
([ci-cd.md](ci-cd.md)). Elle se lance avec les mêmes variables que ci-dessous, fournies par
l'environnement (jamais écrites dans l'image) :

```bash
docker run -d --name barachap-api --read-only --tmpfs /tmp --cap-drop ALL \
    --security-opt no-new-privileges --env-file /etc/barachap/api.env \
    -v /srv/barachap/fichiers:/donnees/fichiers -p 127.0.0.1:8001:8001 \
    -e FORWARDED_ALLOW_IPS=127.0.0.1 ghcr.io/proprietaire/depot:latest
```

`compose.demo.yaml` montre l'ensemble (base, migration avec le propriétaire, API avec le rôle
limité, tâches). C'est une démonstration : ses réglages ne conviennent pas tels quels à la
production ([docker.md](docker.md)).

## API

```bash
uv run --no-dev uvicorn app.main:app --host 127.0.0.1 --port 8001 --workers 2 \
    --proxy-headers --forwarded-allow-ips 127.0.0.1
```

L'API écoute en local : le serveur frontal s'occupe du HTTPS.

```nginx
server {
    listen 443 ssl;
    server_name api.exemple.ci;
    ssl_certificate     /chemin/certificat.pem;
    ssl_certificate_key /chemin/cle.pem;

    client_max_body_size 6m;
    # L'API envoie elle-même Strict-Transport-Security quand elle voit que la requête
    # est arrivée en HTTPS (X-Forwarded-Proto). Ne pas l'ajouter ici : il serait en double.

    location / {
        proxy_pass http://127.0.0.1:8001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**Adresse des visiteurs.** Les demandes de code sont limitées par adresse IP (30 par heure).
Si le serveur frontal est sur une autre machine, mettre son adresse dans
`--forwarded-allow-ips` ; sinon tous les visiteurs partagent la sienne et se bloquent entre
eux.

## Tâches planifiées

Un seul processus à lancer à côté de l'API, comme un service qui redémarre tout seul :

```bash
uv run --no-dev python -m app.cli planifier
```

```ini
# /etc/systemd/system/barachap-taches.service
[Unit]
Description=Tâches planifiées BARA'CHAP
After=network.target postgresql.service

[Service]
User=barachap
WorkingDirectory=/srv/barachap
ExecStart=/usr/local/bin/uv run --no-dev python -m app.cli planifier
Restart=always

[Install]
WantedBy=multi-user.target
```

À la place, cron peut lancer une passe : `*/5 * * * * … python -m app.cli taches`.

Surveiller `GET /api/v1/admin/taches` : `en_retard` vaut `true` quand une tâche n'a pas
réussi depuis une heure. Rien ne prévient tout seul.

## Sauvegardes

La base **et** le dossier des fichiers, ensemble, chaque jour, avec une copie hors du serveur.
La base d'abord : un fichier en trop est sans conséquence, un fichier manquant non.

```bash
pg_dump --format=custom --file=barachap-$(date +%F).dump barachap
tar czf fichiers-$(date +%F).tar.gz -C "$DOSSIER_STOCKAGE" .
```

Restauration dans une base neuve :

```bash
createdb barachap
pg_restore --no-owner --no-privileges --dbname=barachap barachap-AAAA-MM-JJ.dump
uv run --no-dev python -m app.cli preparer-role --nom barachap_app
```

Sur le poste de développement (PowerShell, base dans Docker) :

```powershell
docker compose exec -T db pg_dump -U barachap --format=custom --file=/tmp/barachap.dump barachap
docker compose cp db:/tmp/barachap.dump sauvegarde-barachap.dump
docker compose exec -T db unlink /tmp/barachap.dump
Copy-Item var\fichiers sauvegarde-fichiers -Recurse
```

**La clé `CLE_CHIFFREMENT`** se garde à part, par exemple dans un gestionnaire de mots de
passe, **jamais avec les sauvegardes des fichiers**. Sans elle, les documents des
réparateurs restaurés sont illisibles. Elle ne se change pas : aucune commande ne
rechiffre les fichiers avec une nouvelle clé. Après la mise à jour d'un serveur qui avait
déjà des documents : `uv run --no-dev python -m app.cli chiffrer-fichiers`.

Les sauvegardes contiennent des données personnelles : les chiffrer et limiter leur accès.
Essayer une restauration avant le lancement.

## À surveiller ensuite

- Les notes vocales ne sont pas nettoyées : certains téléphones y inscrivent des
  métadonnées, et le client peut y dicter son adresse. À écouter avant de les partager avec
  un réparateur. Vérifier aussi les photos partagées (enseigne, numéro visible).
- Les fichiers sont sur le disque du serveur ; un stockage externe de type S3 peut le
  remplacer (`app/core/stockage.py`).
- La limite par adresse ralentit les abus sans les empêcher tous : suivre le volume d'e-mails
  envoyés chez le fournisseur SMTP et y poser un plafond.
