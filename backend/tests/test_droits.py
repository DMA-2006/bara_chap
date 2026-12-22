"""Chaque rôle n'accède qu'à ce qui lui revient."""

import uuid

import pytest

from app.main import app
from app.modules.comptes.models import Role

# Toute route absente de cette liste doit exiger une connexion.
ROUTES_PUBLIQUES = {
    "/api/v1/health",
    "/api/v1/auth/code",
    "/api/v1/auth/verifier",
    "/api/v1/auth/inscription",
    "/api/v1/auth/inscription-reparateur",
    "/api/v1/auth/creer-compte",
    "/api/v1/auth/connexion",
    "/api/v1/auth/mot-de-passe",
    "/api/v1/auth/google",
    # Commune la plus proche d'un point : utile avant l'inscription, calcul local.
    "/api/v1/geo/commune",
}

ID = uuid.uuid4()
PERSONNEL = {Role.OPERATEUR, Role.ADMIN}
ADMIN = {Role.ADMIN}
CLIENT_ET_PERSONNEL = {Role.CLIENT, *PERSONNEL}
PUBLIC = {Role.CLIENT, Role.REPARATEUR}

# (méthode, chemin) : rôles autorisés
DROITS = {
    ("GET", "/moi"): set(Role),
    ("POST", "/auth/deconnexion"): set(Role),
    ("POST", "/auth/deconnexion-partout"): set(Role),
    ("PATCH", "/moi/entreprise"): {Role.CLIENT},
    # Mon compte : profil, photo et code secret pour tous ; capacités pour le public.
    ("PATCH", "/moi"): set(Role),
    ("PUT", "/moi/photo"): set(Role),
    ("GET", "/utilisateurs/{utilisateur_id}/photo"): set(Role),
    ("PUT", "/moi/code-secret"): set(Role),
    ("PUT", "/moi/mot-de-passe"): set(Role),
    ("POST", "/moi/client"): PUBLIC,
    ("POST", "/moi/prestataire"): PUBLIC,
    ("PUT", "/moi/numero-paiement"): {Role.REPARATEUR},
    ("GET", "/entreprises"): PERSONNEL,
    ("GET", "/entreprises/{entreprise_id}"): PERSONNEL,
    ("GET", "/reparateurs"): PERSONNEL,
    ("GET", "/reparateurs/{reparateur_id}"): PERSONNEL,
    ("PATCH", "/admin/entreprises/{entreprise_id}"): ADMIN,
    ("GET", "/admin/courriel"): ADMIN,
    ("PUT", "/admin/courriel"): ADMIN,
    ("POST", "/admin/courriel/test"): ADMIN,
    ("GET", "/admin/utilisateurs"): ADMIN,
    ("GET", "/admin/utilisateurs/comptes"): ADMIN,
    ("POST", "/admin/utilisateurs"): ADMIN,
    ("PATCH", "/admin/utilisateurs/{utilisateur_id}"): ADMIN,
    ("POST", "/admin/reparateurs"): ADMIN,
    ("PATCH", "/admin/reparateurs/{reparateur_id}"): ADMIN,
    ("POST", "/admin/reparateurs/{reparateur_id}/valider"): ADMIN,
    ("POST", "/admin/reparateurs/{reparateur_id}/suspendre"): ADMIN,
    ("GET", "/admin/parametres"): ADMIN,
    ("PUT", "/admin/parametres/{cle}"): ADMIN,
    ("PUT", "/admin/reparateurs/{reparateur_id}/photo"): ADMIN,
    ("PUT", "/admin/reparateurs/{reparateur_id}/piece-identite"): ADMIN,
    ("GET", "/admin/reparateurs/{reparateur_id}/piece-identite"): ADMIN,
    ("GET", "/reparateurs/{reparateur_id}/photo"): PERSONNEL,
    # Inscription des réparateurs : le candidat remplit, l'administrateur examine.
    ("GET", "/moi/inscription"): {Role.REPARATEUR},
    ("PATCH", "/moi/inscription"): {Role.REPARATEUR},
    ("PUT", "/moi/inscription/photo"): {Role.REPARATEUR},
    ("PUT", "/moi/inscription/piece-identite"): {Role.REPARATEUR},
    ("POST", "/moi/inscription/preuves"): {Role.REPARATEUR},
    ("POST", "/moi/inscription/preuves/{preuve_id}/retirer"): {Role.REPARATEUR},
    ("POST", "/moi/inscription/envoyer"): {Role.REPARATEUR},
    ("GET", "/admin/reparateurs/{reparateur_id}/dossier"): ADMIN,
    ("GET", "/admin/reparateurs/{reparateur_id}/preuves/{preuve_id}"): ADMIN,
    ("POST", "/admin/reparateurs/{reparateur_id}/refuser"): ADMIN,
    ("GET", "/admin/consultations"): ADMIN,
    # Traçabilité : argent, journal, santé de l'API.
    ("GET", "/admin/transactions"): ADMIN,
    ("GET", "/admin/transactions/resume"): ADMIN,
    ("GET", "/admin/journal"): ADMIN,
    ("GET", "/admin/sante"): ADMIN,
    ("POST", "/demandes"): {Role.CLIENT},
    ("GET", "/demandes"): CLIENT_ET_PERSONNEL,
    ("GET", "/demandes/{demande_id}"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/annuler"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/prendre-en-charge"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/journal"): PERSONNEL,
    # Le réparateur n'y accède qu'à son propre fil : voir test_echanges.py.
    ("GET", "/demandes/{demande_id}/messages"): set(Role),
    ("POST", "/demandes/{demande_id}/messages"): set(Role),
    ("POST", "/demandes/{demande_id}/messages/fichier"): set(Role),
    ("GET", "/demandes/{demande_id}/pieces-jointes"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/pieces-jointes"): CLIENT_ET_PERSONNEL,
    ("GET", "/pieces-jointes/{piece_id}/contenu"): set(Role),
    ("GET", "/moi/fils"): {Role.REPARATEUR},
    # Offres des réparateurs : jamais pour le client.
    ("POST", "/demandes/{demande_id}/offres"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/offres"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/offres/{offre_id}/refuser"): PERSONNEL,
    ("GET", "/moi/offres"): {Role.REPARATEUR},
    ("GET", "/moi/offres/{offre_id}"): {Role.REPARATEUR},
    ("PUT", "/moi/offres/{offre_id}/prix"): {Role.REPARATEUR},
    ("POST", "/moi/offres/{offre_id}/decliner"): {Role.REPARATEUR},
    # Diagnostic payant : le client accepte, le réparateur désigné fait la visite.
    ("POST", "/demandes/{demande_id}/diagnostics"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/diagnostics"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/diagnostics/{diagnostic_id}/accepter"): {Role.CLIENT},
    ("POST", "/demandes/{demande_id}/diagnostics/{diagnostic_id}/refuser"): {Role.CLIENT},
    ("POST", "/demandes/{demande_id}/diagnostics/{diagnostic_id}/planifier"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/diagnostics/{diagnostic_id}/realiser"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/diagnostics/{diagnostic_id}/annuler"): PERSONNEL,
    (
        "GET",
        "/demandes/{demande_id}/diagnostics/{diagnostic_id}/photo-reparateur",
    ): CLIENT_ET_PERSONNEL,
    ("GET", "/moi/diagnostics"): {Role.REPARATEUR},
    ("GET", "/moi/diagnostics/{diagnostic_id}"): {Role.REPARATEUR},
    ("POST", "/moi/diagnostics/{diagnostic_id}/realiser"): {Role.REPARATEUR},
    # Devis : jamais pour le réparateur.
    ("GET", "/demandes/{demande_id}/devis/simulation"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/devis"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/devis"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/devis/{devis_id}/accepter"): {Role.CLIENT},
    ("POST", "/demandes/{demande_id}/devis/{devis_id}/refuser"): {Role.CLIENT},
    ("POST", "/demandes/{demande_id}/relancer"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/devis/{devis_id}/retirer"): PERSONNEL,
    # Paiements : l'administrateur les saisit, le réparateur ne les voit pas.
    ("POST", "/demandes/{demande_id}/paiements"): ADMIN,
    ("GET", "/demandes/{demande_id}/paiements"): CLIENT_ET_PERSONNEL,
    ("GET", "/demandes/{demande_id}/localisation"): CLIENT_ET_PERSONNEL,
    ("PUT", "/demandes/{demande_id}/localisation"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/affecter"): PERSONNEL,
    ("PUT", "/demandes/{demande_id}/creneau"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/desaffecter"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/interventions"): PERSONNEL,
    ("GET", "/demandes/{demande_id}/intervention"): CLIENT_ET_PERSONNEL,
    ("GET", "/demandes/{demande_id}/intervention/photo-reparateur"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/valider"): {Role.CLIENT},
    ("GET", "/moi/interventions"): {Role.REPARATEUR},
    ("GET", "/moi/interventions/{intervention_id}"): {Role.REPARATEUR},
    ("POST", "/moi/interventions/{intervention_id}/photos"): {Role.REPARATEUR},
    ("POST", "/moi/interventions/{intervention_id}/demarrer"): {Role.REPARATEUR},
    # Suivi en route : le réparateur partage, le client et l'équipe regardent.
    ("PUT", "/moi/interventions/{intervention_id}/trajet"): {Role.REPARATEUR},
    ("GET", "/moi/interventions/{intervention_id}/trajet"): {Role.REPARATEUR},
    ("POST", "/moi/interventions/{intervention_id}/trajet/arreter"): {Role.REPARATEUR},
    ("GET", "/demandes/{demande_id}/suivi"): CLIENT_ET_PERSONNEL,
    # Le chemin par la route entre deux points : tout compte connecté.
    ("GET", "/itineraire"): set(Role),
    ("POST", "/moi/interventions/{intervention_id}/terminer"): {Role.REPARATEUR},
    ("POST", "/moi/interventions/{intervention_id}/complement"): {Role.REPARATEUR},
    # Argent : saisi et corrigé par l'administrateur. La facture, jamais pour le réparateur.
    ("POST", "/demandes/{demande_id}/paiements/{paiement_id}/annuler"): ADMIN,
    ("POST", "/demandes/{demande_id}/facture"): ADMIN,
    ("GET", "/demandes/{demande_id}/facture"): CLIENT_ET_PERSONNEL,
    ("GET", "/factures"): CLIENT_ET_PERSONNEL,
    ("GET", "/demandes/{demande_id}/finances"): PERSONNEL,
    ("GET", "/entreprises/{entreprise_id}/encours"): PERSONNEL,
    ("GET", "/admin/a-payer"): ADMIN,
    ("GET", "/admin/reparateurs/{reparateur_id}/retenues"): ADMIN,
    ("POST", "/admin/reparateurs/{reparateur_id}/retenues"): ADMIN,
    ("POST", "/admin/retenues/{retenue_id}/annuler"): ADMIN,
    ("POST", "/demandes/{demande_id}/imputations"): ADMIN,
    ("POST", "/demandes/{demande_id}/imputations/{imputation_id}/annuler"): ADMIN,
    ("GET", "/moi/paiements"): {Role.REPARATEUR},
    # Annulation et litiges.
    ("GET", "/demandes/{demande_id}/annulation"): CLIENT_ET_PERSONNEL,
    ("PUT", "/demandes/{demande_id}/annulation"): ADMIN,
    ("POST", "/demandes/{demande_id}/litige"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/litige/trancher"): ADMIN,
    ("POST", "/moi/interventions/{intervention_id}/litige"): {Role.REPARATEUR},
    # Pilotage : relances, indicateurs et tâches planifiées.
    ("GET", "/admin/relances"): ADMIN,
    ("GET", "/admin/indicateurs"): ADMIN,
    ("GET", "/admin/taches"): ADMIN,
    # Garantie.
    ("POST", "/demandes/{demande_id}/garantie"): CLIENT_ET_PERSONNEL,
    ("GET", "/demandes/{demande_id}/garantie"): CLIENT_ET_PERSONNEL,
    ("POST", "/demandes/{demande_id}/garantie/{retour_id}/planifier"): PERSONNEL,
    ("POST", "/demandes/{demande_id}/garantie/{retour_id}/cloturer"): PERSONNEL,
    # Profils & marché : annuaire pour tout compte connecté, profil et opportunités pour le
    # prestataire, intérêts et activité globale pour l'équipe.
    ("GET", "/prestataires"): set(Role),
    ("GET", "/prestataires/{prestataire_id}"): set(Role),
    ("GET", "/prestataires/{prestataire_id}/photo"): set(Role),
    ("GET", "/prestataires/{prestataire_id}/realisations/{photo_id}"): set(Role),
    ("GET", "/moi/prestataire"): {Role.REPARATEUR},
    ("PATCH", "/moi/prestataire"): {Role.REPARATEUR},
    ("PUT", "/moi/position"): {Role.REPARATEUR},
    ("POST", "/moi/realisations"): {Role.REPARATEUR},
    ("DELETE", "/moi/realisations/{photo_id}"): {Role.REPARATEUR},
    ("GET", "/moi/opportunites"): {Role.REPARATEUR},
    ("POST", "/moi/opportunites/{demande_id}/interet"): {Role.REPARATEUR},
    ("DELETE", "/moi/opportunites/{demande_id}/interet"): {Role.REPARATEUR},
    ("GET", "/demandes/{demande_id}/interets"): PERSONNEL,
    ("GET", "/moi/activite"): set(Role),
    ("GET", "/admin/activite"): PERSONNEL,
}


def routes_declarees() -> set[tuple[str, str]]:
    return {
        (methode.upper(), chemin)
        for chemin, operations in app.openapi()["paths"].items()
        for methode in operations
    }


def url(chemin: str) -> str:
    return "/api/v1" + chemin.format(
        entreprise_id=ID,
        reparateur_id=ID,
        utilisateur_id=ID,
        demande_id=ID,
        piece_id=ID,
        offre_id=ID,
        devis_id=ID,
        diagnostic_id=ID,
        preuve_id=ID,
        intervention_id=ID,
        paiement_id=ID,
        retenue_id=ID,
        imputation_id=ID,
        retour_id=ID,
        prestataire_id=ID,
        photo_id=ID,
        cle="inconnue",
    )


def test_chaque_route_protegee_a_une_regle_de_droits() -> None:
    # Échoue dès qu'une route est ajoutée sans décider qui peut l'appeler.
    protegees = {
        (methode, chemin.removeprefix("/api/v1"))
        for methode, chemin in routes_declarees()
        if chemin not in ROUTES_PUBLIQUES
    }
    assert protegees == set(DROITS)


@pytest.mark.parametrize(("methode", "chemin"), sorted(DROITS))
def test_connexion_obligatoire(client, methode: str, chemin: str) -> None:
    sans_jeton = client.request(methode, url(chemin))
    faux_jeton = client.request(methode, url(chemin), headers={"Authorization": "Bearer faux"})

    assert sans_jeton.status_code == 401
    assert faux_jeton.status_code == 401


@pytest.mark.parametrize("role", list(Role))
@pytest.mark.parametrize(("methode", "chemin"), sorted(DROITS))
def test_matrice_des_droits(client, creer_compte, methode: str, chemin: str, role: Role) -> None:
    compte = creer_compte(role)

    reponse = client.request(methode, url(chemin), headers=compte.headers)

    if role in DROITS[(methode, chemin)]:
        assert reponse.status_code not in (401, 403)
    else:
        assert reponse.status_code == 403
