"""Le compte PostgreSQL de l'application en production : lire et écrire, rien de plus.

Il ne possède aucune table : il ne peut ni modifier le schéma, ni désactiver les
protections des factures et du journal. À relancer après chaque migration.
"""

from psycopg import sql
from sqlalchemy import Engine

from app.core.errors import ErreurMetier

# Les seules tables où l'application efface des lignes.
TABLES_AVEC_SUPPRESSION = (
    "code_otp",
    "session_utilisateur",
    "offre_piece",
    "relance_facture",
    "preuve_metier",
    # Purgées par la tâche « purger » (app/modules/auth/service.py).
    "tentative_connexion",
    "inscription_google",
    # Un réparateur retire son intérêt pour une demande.
    "interet_demande",
    # Les positions d'un trajet fini (tâche « effacer-trajets »).
    "position_en_route",
)


def preparer(engine: Engine, nom: str, mot_de_passe: str) -> None:
    """Crée ou met à jour le rôle. La connexion doit être celle du propriétaire des tables."""
    if len(mot_de_passe) < 16:
        raise ErreurMetier(422, "mot_de_passe_court", "Mot de passe de 16 caractères au moins")
    connexion = engine.raw_connection()
    try:
        with connexion.cursor() as curseur:
            curseur.execute("SELECT current_user, current_database()")
            proprietaire, base = curseur.fetchone()
            if nom == proprietaire:
                raise ErreurMetier(
                    409, "role_proprietaire", "Choisir un autre rôle que celui des migrations"
                )
            curseur.execute(
                "SELECT rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication "
                "OR rolbypassrls FROM pg_roles WHERE rolname = %s",
                (nom,),
            )
            existant = curseur.fetchone()
            if existant and existant[0]:
                raise ErreurMetier(
                    409, "role_trop_puissant", "Ce rôle a des droits d'administration"
                )
            # Un rôle neuf n'en a aucun. Les nommer ici exigerait un compte super-utilisateur
            # pour la modification, ce qu'un hébergeur de base ne donne pas.
            role = sql.Identifier(nom)
            curseur.execute(
                sql.SQL("{verbe} ROLE {role} WITH LOGIN PASSWORD {secret}").format(
                    verbe=sql.SQL("ALTER" if existant else "CREATE"),
                    role=role,
                    secret=sql.Literal(mot_de_passe),
                )
            )
            for ordre in _droits(role, sql.Identifier(base)):
                curseur.execute(ordre)
        connexion.commit()
    finally:
        connexion.close()


def _droits(role: sql.Identifier, base: sql.Identifier) -> list[sql.Composed]:
    suppressions = sql.SQL(", ").join(map(sql.Identifier, TABLES_AVEC_SUPPRESSION))
    ordres = (
        "GRANT CONNECT ON DATABASE {base} TO {role}",
        "GRANT USAGE ON SCHEMA public TO {role}",
        # On repart de zéro : un droit retiré d'ici disparaît aussi de la base.
        "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM {role}",
        "GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO {role}",
        "GRANT DELETE ON {suppressions} TO {role}",
        # Le journal s'écrit et se lit, c'est tout.
        "REVOKE UPDATE ON journal_statut FROM {role}",
        "REVOKE UPDATE ON consultation_donnees FROM {role}",
        # Sur une facture, seule la date de paiement évolue.
        "REVOKE UPDATE ON facture FROM {role}",
        "GRANT UPDATE (payee_le) ON facture TO {role}",
        "REVOKE INSERT, UPDATE ON alembic_version FROM {role}",
        "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {role}",
        # Les tables des prochaines migrations, en attendant que la commande soit relancée.
        "ALTER DEFAULT PRIVILEGES IN SCHEMA public "
        "GRANT SELECT, INSERT, UPDATE ON TABLES TO {role}",
        "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO {role}",
    )
    return [
        sql.SQL(ordre).format(role=role, base=base, suppressions=suppressions) for ordre in ordres
    ]
