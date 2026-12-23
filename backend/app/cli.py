"""Commandes d'administration lancées sur le serveur.

uv run python -m app.cli creer-admin --email prenom@exemple.ci --telephone 0700000000
    --nom "Prénom Nom"        (à écrire sur une seule ligne ; le mot de passe est demandé)
uv run python -m app.cli definir-mot-de-passe --email prenom@exemple.ci
uv run python -m app.cli planifier              # exécute les tâches toutes les 5 minutes
uv run python -m app.cli taches                 # une seule passe, pour cron
uv run python -m app.cli expirer-devis          # une seule tâche
uv run python -m app.cli preparer-role --nom barachap_app
uv run python -m app.cli chiffrer-fichiers      # documents reçus avant le chiffrement
"""

import argparse
import getpass
import logging
import os
import sys
import time
from collections.abc import Callable

import psycopg
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import create_engine, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import models  # noqa: F401  (enregistre toutes les tables)
from app.core import role_application
from app.core.config import get_settings
from app.core.database import get_engine
from app.core.errors import ErreurMetier
from app.core.securite import hacher_mot_de_passe
from app.core.stockage import get_stockage
from app.core.types import MotDePasse
from app.modules.auth.sessions import revoquer_sessions
from app.modules.comptes import service
from app.modules.comptes.models import Role, Utilisateur
from app.modules.comptes.schemas import PersonnelCreation
from app.modules.taches import service as taches

VARIABLE_MOT_DE_PASSE = "MOT_DE_PASSE_ROLE"
# Pour les scripts d'installation ; sinon le mot de passe est demandé au clavier.
VARIABLE_MOT_DE_PASSE_COMPTE = "MOT_DE_PASSE_COMPTE"
_REGLE_MOT_DE_PASSE = TypeAdapter(MotDePasse)


def creer_admin(
    db: Session, email: str, telephone: str, nom: str, mot_de_passe: str | None = None
) -> Utilisateur:
    donnees = PersonnelCreation(email=email, telephone=telephone, nom=nom, role=Role.ADMIN)
    utilisateur = service.ajouter_utilisateur(
        db, donnees.email, donnees.telephone, donnees.nom, donnees.role
    )
    if mot_de_passe is not None:
        utilisateur.mot_de_passe = hacher_mot_de_passe(
            _REGLE_MOT_DE_PASSE.validate_python(mot_de_passe)
        )
    db.commit()
    return utilisateur


def definir_mot_de_passe(db: Session, email: str, mot_de_passe: str) -> Utilisateur:
    """Pour un compte créé sans mot de passe, ou bloqué. Débloque le compte.

    Les connexions ouvertes sont fermées : l'ancien mot de passe a pu fuiter.
    """
    valide = _REGLE_MOT_DE_PASSE.validate_python(mot_de_passe)
    utilisateur = db.scalar(select(Utilisateur).where(Utilisateur.email == email.strip().lower()))
    if utilisateur is None:
        raise ErreurMetier(404, "compte_introuvable", f"Aucun compte avec l'adresse {email}")
    utilisateur.mot_de_passe = hacher_mot_de_passe(valide)
    utilisateur.echecs_connexion = 0
    utilisateur.bloque_jusqu_au = None
    revoquer_sessions(db, utilisateur.id)
    db.commit()
    return utilisateur


def _lire_mot_de_passe_du_compte() -> str:
    # Jamais en argument : il resterait dans l'historique du terminal.
    return os.environ.get(VARIABLE_MOT_DE_PASSE_COMPTE) or getpass.getpass(
        "Mot de passe du compte (8 caractères au moins, une lettre et un chiffre) : "
    )


def planifier(minutes: float, attendre: Callable[[float], object] = time.sleep) -> None:
    """Exécute toutes les tâches, attend, recommence. Ctrl+C pour arrêter.

    time.sleep et non un événement : sous Windows, Ctrl+C n'interrompt pas ce dernier.
    """
    while True:
        for nom, bilan in taches.executer_tout(get_engine()).items():
            if bilan.traites or bilan.echecs:
                logging.info("%s : %s traité(s), %s échec(s)", nom, bilan.traites, bilan.echecs)
        attendre(minutes * 60)


def _afficher(bilans: dict) -> int:
    for nom, bilan in bilans.items():
        print(f"{nom} : {bilan.traites} traité(s), {bilan.echecs} échec(s)")
    return 1 if any(bilan.echecs for bilan in bilans.values()) else 0


def _preparer_role(nom: str) -> None:
    # Jamais en argument : la commande resterait dans l'historique du terminal.
    mot_de_passe = os.environ.get(VARIABLE_MOT_DE_PASSE) or getpass.getpass(
        f"Mot de passe du rôle {nom} : "
    )
    reglages = get_settings()
    engine = create_engine(reglages.database_url_migrations or reglages.database_url)
    try:
        role_application.preparer(engine, nom, mot_de_passe)
    finally:
        engine.dispose()
    print(f"Rôle {nom} prêt. L'utiliser dans DATABASE_URL.")


def _lire_les_options(arguments: list[str] | None) -> argparse.Namespace:
    parseur = argparse.ArgumentParser(prog="python -m app.cli")
    commandes = parseur.add_subparsers(dest="commande", required=True)
    admin = commandes.add_parser("creer-admin", help="créer un compte administrateur")
    admin.add_argument("--email", required=True)
    admin.add_argument("--telephone", required=True)
    admin.add_argument("--nom", required=True)
    mdp = commandes.add_parser("definir-mot-de-passe", help="définir le mot de passe d'un compte")
    mdp.add_argument("--email", required=True)
    boucle = commandes.add_parser("planifier", help="exécuter les tâches en continu")
    boucle.add_argument("--minutes", type=float, default=5, help="intervalle entre deux passes")
    commandes.add_parser("taches", help="exécuter une fois toutes les tâches")
    for tache in taches.TACHES.values():
        commandes.add_parser(tache.nom, help=tache.description)
    commandes.add_parser("chiffrer-fichiers", help="chiffrer les documents restés en clair")
    role = commandes.add_parser("preparer-role", help="créer le compte PostgreSQL limité")
    role.add_argument("--nom", required=True)
    options = parseur.parse_args(arguments)
    if options.commande == "planifier" and options.minutes <= 0:
        parseur.error("--minutes doit être positif")
    return options


def main(arguments: list[str] | None = None) -> int:
    options = _lire_les_options(arguments)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    try:
        if options.commande == "planifier":
            print(f"Tâches exécutées toutes les {options.minutes:g} minutes (Ctrl+C : arrêter)")
            planifier(options.minutes)
        elif options.commande == "taches":
            return _afficher(taches.executer_tout(get_engine()))
        elif options.commande in taches.TACHES:
            bilan = taches.executer(get_engine(), taches.TACHES[options.commande])
            if bilan is None:
                print("Cette tâche tourne déjà.", file=sys.stderr)
                return 1
            return _afficher({options.commande: bilan})
        elif options.commande == "chiffrer-fichiers":
            print(f"{get_stockage().chiffrer_les_fichiers_en_clair()} fichier(s) chiffré(s)")
        elif options.commande == "preparer-role":
            _preparer_role(options.nom)
        elif options.commande == "definir-mot-de-passe":
            mot_de_passe = _lire_mot_de_passe_du_compte()
            with Session(get_engine(), expire_on_commit=False) as db:
                utilisateur = definir_mot_de_passe(db, options.email, mot_de_passe)
                print(f"Mot de passe enregistré pour {utilisateur.email}")
        else:
            mot_de_passe = _lire_mot_de_passe_du_compte()
            with Session(get_engine(), expire_on_commit=False) as db:
                utilisateur = creer_admin(
                    db, options.email, options.telephone, options.nom, mot_de_passe
                )
                print(f"Administrateur créé : {utilisateur.nom} ({utilisateur.email})")
    except KeyboardInterrupt:
        print("Arrêt.")
    except ValidationError as erreur:
        for detail in erreur.errors():
            print(f"{detail['loc'][0]} : {detail['msg']}", file=sys.stderr)
        return 1
    except ErreurMetier as erreur:
        print(erreur.message, file=sys.stderr)
        return 1
    except (SQLAlchemyError, psycopg.Error) as erreur:
        print(f"Base de données : {type(erreur).__name__}", file=sys.stderr)
        logging.debug("Détail", exc_info=True)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
