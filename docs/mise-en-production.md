# Mise en production

Aucun hébergeur n'est encore choisi : les exemples de serveur frontal et de services sont à
adapter et à vérifier sur la machine réelle.

## Ce qui bloque encore le lancement

| Sujet | Pourquoi |
|---|---|
| **Fournisseur de SMS** | Aucun n'est intégré. En mode `prod`, l'envoi est refusé : personne ne peut se connecter et aucune relance ne part. Écrire une classe dans `app/modules/auth/sms.py` et la renvoyer depuis `get_envoi_sms()` |
| Factures | Ni TVA, ni avoir, ni PDF : modèle et fiscalité à valider avec un comptable |
| Données personnelles | Loi ivoirienne et démarches ARTCI à vérifier ; décider qui accède aux pièces d'identité et combien de temps les garder |
| Frais de paiement | Les demander au fournisseur et régler `frais_encaissement_taux`, `frais_reversement_taux` |

## Réglages du serveur (`.env`)

| Variable | Valeur |
|---|---|
| `ENVIRONMENT` | `prod` (documentation masquée, SMS de développement interdit) |
| `SECRET_KEY` | Au moins 32 caractères aléatoires, propres à ce serveur |
| `DATABASE_URL` | Le rôle limité de l'application (voir plus bas) |
| `DATABASE_URL_MIGRATIONS` | Le propriétaire des tables |
| `CORS_ORIGINES` | Les sites du client web et du back-office, par exemple `https://app.exemple.ci,https://bureau.exemple.ci` |
| `DOSSIER_STOCKAGE` | Un dossier hors du code, sauvegardé |

Le fichier `.env` ne doit être lisible que par le compte qui fait tourner l'application.
`DATABASE_URL_MIGRATIONS` n'a pas besoin d'y rester : on peut la fournir seulement le temps
des migrations.

## Base de données

PostgreSQL 16, joignable seulement par le serveur de l'application.

```bash
uv sync --no-dev
uv run --no-dev alembic upgrade head
uv run --no-dev python -m app.cli preparer-role --nom barachap_app
uv run --no-dev python -m app.cli creer-admin --telephone 0700000000 --nom "Prénom Nom"
```

`preparer-role` demande un mot de passe (16 caractères au moins), ou le lit dans la variable
`MOT_DE_PASSE_ROLE`. Le compte du propriétaire doit pouvoir créer des rôles.

**À relancer après chaque migration**, avec le même mot de passe.

Le rôle de l'application lit et écrit les données. Il ne peut ni modifier le schéma, ni
désactiver les protections, ni supprimer une facture, un paiement ou le journal des statuts.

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
    add_header Strict-Transport-Security "max-age=31536000" always;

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

Les sauvegardes contiennent des données personnelles : les chiffrer et limiter leur accès.
Essayer une restauration avant le lancement.

## À surveiller ensuite

- Les notes vocales ne sont pas nettoyées : certains téléphones y inscrivent des
  métadonnées, et le client peut y dicter son adresse. À écouter avant de les partager avec
  un réparateur. Vérifier aussi les photos partagées (enseigne, numéro visible).
- Les fichiers sont sur le disque du serveur ; un stockage externe de type S3 peut le
  remplacer (`app/core/stockage.py`).
- La limite par adresse ralentit les abus sans les empêcher tous : suivre la dépense SMS chez
  le fournisseur et y poser un plafond.
