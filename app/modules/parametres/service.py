import uuid
from enum import StrEnum

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horaires import Horaires
from app.core.horloge import maintenant
from app.modules.parametres.models import Parametre


class Cle(StrEnum):
    # Chaque clé ajoutée ici doit être insérée en base par une migration et bornée
    # ci-dessous. Les taux sont en pour mille : 200 = 20 %.
    PLAFOND_ENCOURS_DEFAUT = "plafond_encours_defaut"
    MARGE_MIN_TAUX = "marge_min_taux"
    MARGE_MIN_MONTANT = "marge_min_montant"
    MARGE_CIBLE_MIN_TAUX = "marge_cible_min_taux"
    MARGE_CIBLE_MAX_TAUX = "marge_cible_max_taux"
    FRAIS_ENCAISSEMENT_TAUX = "frais_encaissement_taux"
    FRAIS_REVERSEMENT_TAUX = "frais_reversement_taux"
    ACOMPTE_TAUX = "acompte_taux"
    DEVIS_VALIDITE_HEURES = "devis_validite_heures"
    CONSULTATION_MAX_REPARATEURS = "consultation_max_reparateurs"
    PREUVES_PHOTOS_MIN = "preuves_photos_min"
    VALIDATION_AUTO_HEURES = "validation_auto_heures"
    GARANTIE_JOURS = "garantie_jours"
    DELAI_PAIEMENT_CLIENT_JOURS = "delai_paiement_client_jours"
    BLOCAGE_IMPAYE_JOURS = "blocage_impaye_jours"
    DELAI_PAIEMENT_REPARATEUR_HEURES = "delai_paiement_reparateur_heures"
    FRAIS_DEPLACEMENT_ANNULATION = "frais_deplacement_annulation"
    # À zéro, aucun diagnostic payant ne se propose.
    DIAGNOSTIC_PRIX_CLIENT = "diagnostic_prix_client"
    DIAGNOSTIC_PART_REPARATEUR = "diagnostic_part_reparateur"
    # Documents d'une inscription de réparateur refusée ou abandonnée.
    CONSERVATION_CANDIDATURE_JOURS = "conservation_candidature_jours"
    RELANCE_1_JOURS = "relance_1_jours"
    RELANCE_2_JOURS = "relance_2_jours"
    HEURE_OUVERTURE = "heure_ouverture"
    HEURE_FERMETURE = "heure_fermeture"
    JOURS_OUVRES_PAR_SEMAINE = "jours_ouvres_par_semaine"
    # Les cibles des indicateurs (section 11 du cahier des charges).
    CIBLE_DEMANDES_PAR_MOIS = "cible_demandes_par_mois"
    CIBLE_ACCEPTATION_TAUX = "cible_acceptation_taux"
    CIBLE_CLIENTS_FIDELES_TAUX = "cible_clients_fideles_taux"
    CIBLE_DELAI_DEVIS_MINUTES = "cible_delai_devis_minutes"
    CIBLE_DELAI_INTERVENTION_HEURES = "cible_delai_intervention_heures"
    CIBLE_SANS_RETOUR_TAUX = "cible_sans_retour_taux"
    CIBLE_LITIGES_TAUX = "cible_litiges_taux"
    CIBLE_REPARATEURS_ACTIFS = "cible_reparateurs_actifs"
    CIBLE_MARGE_TAUX = "cible_marge_taux"
    CIBLE_DELAI_ENCAISSEMENT_JOURS = "cible_delai_encaissement_jours"


# (minimum, maximum). Marge (700 au plus) et frais (200 au plus) restent sous 1000 à eux
# deux : le prix minimal d'un devis se calcule toujours.
BORNES: dict[Cle, tuple[int, int]] = {
    Cle.PLAFOND_ENCOURS_DEFAUT: (0, 2_000_000_000),
    Cle.MARGE_MIN_TAUX: (0, 700),
    Cle.MARGE_MIN_MONTANT: (0, 100_000_000),
    Cle.MARGE_CIBLE_MIN_TAUX: (0, 700),
    Cle.MARGE_CIBLE_MAX_TAUX: (0, 700),
    Cle.FRAIS_ENCAISSEMENT_TAUX: (0, 200),
    Cle.FRAIS_REVERSEMENT_TAUX: (0, 200),
    Cle.ACOMPTE_TAUX: (0, 1000),
    Cle.DEVIS_VALIDITE_HEURES: (1, 720),
    Cle.CONSULTATION_MAX_REPARATEURS: (1, 10),
    Cle.PREUVES_PHOTOS_MIN: (1, 10),
    Cle.VALIDATION_AUTO_HEURES: (1, 720),
    Cle.GARANTIE_JOURS: (0, 365),
    Cle.DELAI_PAIEMENT_CLIENT_JOURS: (0, 90),
    Cle.BLOCAGE_IMPAYE_JOURS: (1, 365),
    Cle.DELAI_PAIEMENT_REPARATEUR_HEURES: (1, 720),
    Cle.FRAIS_DEPLACEMENT_ANNULATION: (0, 100_000_000),
    Cle.DIAGNOSTIC_PRIX_CLIENT: (0, 100_000_000),
    Cle.DIAGNOSTIC_PART_REPARATEUR: (0, 100_000_000),
    Cle.CONSERVATION_CANDIDATURE_JOURS: (1, 3650),
    Cle.RELANCE_1_JOURS: (0, 90),
    Cle.RELANCE_2_JOURS: (0, 90),
    # L'ouverture reste avant la fermeture quelles que soient les valeurs choisies.
    Cle.HEURE_OUVERTURE: (0, 12),
    Cle.HEURE_FERMETURE: (13, 24),
    Cle.JOURS_OUVRES_PAR_SEMAINE: (1, 7),
    Cle.CIBLE_DEMANDES_PAR_MOIS: (0, 1_000_000),
    Cle.CIBLE_ACCEPTATION_TAUX: (0, 1000),
    Cle.CIBLE_CLIENTS_FIDELES_TAUX: (0, 1000),
    Cle.CIBLE_DELAI_DEVIS_MINUTES: (1, 100_000),
    Cle.CIBLE_DELAI_INTERVENTION_HEURES: (1, 10_000),
    Cle.CIBLE_SANS_RETOUR_TAUX: (0, 1000),
    Cle.CIBLE_LITIGES_TAUX: (0, 1000),
    Cle.CIBLE_REPARATEURS_ACTIFS: (0, 100_000),
    Cle.CIBLE_MARGE_TAUX: (0, 1000),
    Cle.CIBLE_DELAI_ENCAISSEMENT_JOURS: (0, 365),
}


def _trouver(db: Session, cle: str) -> Parametre:
    parametre = db.get(Parametre, cle)
    if parametre is None:
        raise ErreurMetier(404, "parametre_inconnu", "Paramètre inconnu")
    return parametre


def lire(db: Session, cle: Cle) -> int:
    return _trouver(db, cle).valeur


def horaires(db: Session) -> Horaires:
    return Horaires(
        ouverture=lire(db, Cle.HEURE_OUVERTURE),
        fermeture=lire(db, Cle.HEURE_FERMETURE),
        jours_par_semaine=lire(db, Cle.JOURS_OUVRES_PAR_SEMAINE),
    )


def lister(db: Session) -> list[Parametre]:
    return list(db.scalars(select(Parametre).order_by(Parametre.cle)))


def modifier(db: Session, cle: str, valeur: int, auteur_id: uuid.UUID) -> Parametre:
    parametre = _trouver(db, cle)
    minimum, maximum = BORNES[Cle(parametre.cle)]
    if not minimum <= valeur <= maximum:
        raise ErreurMetier(
            422, "valeur_hors_bornes", f"Valeur attendue entre {minimum} et {maximum}"
        )
    parametre.valeur = valeur
    parametre.modifie_le = maintenant()
    parametre.modifie_par = auteur_id
    db.commit()
    return parametre
