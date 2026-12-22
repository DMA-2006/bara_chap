"""Ouvrir un compte (particulier ou entreprise), ajouter une capacité, gérer son profil."""

import uuid

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import lire_envoi, preparer_photo
from app.core.horloge import maintenant
from app.core.securite import hacher_mot_de_passe
from app.core.stockage import Stockage, nouvelle_cle
from app.modules.auth import code_secret
from app.modules.auth.schemas_moi import (
    CapacitePrestataire,
    CreationCompte,
    DevenirClient,
    DevenirPrestataire,
)
from app.modules.auth.service import adresse_verifiee, consommer_preuve
from app.modules.auth.sessions import ouvrir_session
from app.modules.comptes import capacites
from app.modules.comptes import service as comptes
from app.modules.comptes.models import Entreprise, Role, TypeClient, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.referentiel import Commune
from app.modules.reparateurs.models import MoyenMobile, Reparateur, StatutReparateur

# Tant que le dossier est entre ses mains, la photo de profil sert aussi de photo du visage.
# Ensuite, BARA'CHAP l'a vérifiée : elle ne change plus sans repasser par l'équipe.
PHOTO_REPARATEUR_MODIFIABLE = (StatutReparateur.EN_ATTENTE, StatutReparateur.REFUSE)


def _contact_par_defaut(utilisateur: Utilisateur) -> str:
    return f"{utilisateur.nom}, {utilisateur.email}"[:200]


def _ajouter_client(
    db: Session,
    utilisateur: Utilisateur,
    type_client: TypeClient,
    commune: Commune,
    adresse: str,
    nom_entreprise: str | None,
    contact_facturation: str | None,
) -> Entreprise:
    """Un particulier est sa propre « entreprise » : son nom, et lui comme contact."""
    if type_client == TypeClient.ENTREPRISE and not nom_entreprise:
        raise ErreurMetier(
            422, "nom_entreprise_requis", "Indiquez le nom de l'entreprise (nom_entreprise)"
        )
    nom = nom_entreprise if type_client == TypeClient.ENTREPRISE else utilisateur.nom
    entreprise = comptes.ajouter_entreprise(
        db,
        utilisateur,
        EntrepriseCreation(
            nom=nom,
            commune=commune,
            adresse=adresse,
            contact_facturation=contact_facturation or _contact_par_defaut(utilisateur),
        ),
    )
    entreprise.type_client = type_client
    return entreprise


def _ajouter_prestataire(
    db: Session, utilisateur: Utilisateur, donnees: CapacitePrestataire, commune: Commune | None
) -> Reparateur:
    """Comme une candidature en ligne : en attente, documents à envoyer, puis examen."""
    if donnees.reference_telephone and donnees.reference_telephone == utilisateur.telephone:
        raise ErreurMetier(409, "reference_invalide", "La référence doit être une autre personne")
    communes = donnees.communes or ([commune] if commune else None)
    if not donnees.metiers or not communes:
        raise ErreurMetier(
            422, "prestataire_incomplet", "Indiquez vos services (metiers) et vos communes"
        )
    instant = maintenant()
    reparateur = Reparateur(
        utilisateur=utilisateur,
        metiers=list(donnees.metiers),
        communes=list(communes),
        numero_paiement=donnees.numero_paiement or utilisateur.telephone,
        moyen_paiement=donnees.moyen_paiement,
        reference_nom=donnees.reference_nom,
        reference_telephone=donnees.reference_telephone,
        inscrit_le=instant,
        derniere_action_le=instant,
    )
    db.add(reparateur)
    db.flush()
    return reparateur


def creer_compte(db: Session, donnees: CreationCompte) -> tuple[Utilisateur, str]:
    """Inscription unifiée, après la vérification de l'adresse e-mail par code."""
    ligne = adresse_verifiee(db, donnees.jeton_inscription)
    # Le rôle garde la première capacité : client d'abord quand la personne veut les deux.
    role = Role.CLIENT if donnees.client else Role.REPARATEUR
    # L'adresse vient du code vérifié, jamais du corps de la requête.
    utilisateur = comptes.ajouter_utilisateur(db, ligne.email, donnees.telephone, donnees.nom, role)
    utilisateur.mot_de_passe = hacher_mot_de_passe(donnees.mot_de_passe)
    utilisateur.code_secret = code_secret.empreinte(donnees.code_secret)
    utilisateur.type_compte = donnees.type_compte
    if donnees.client:
        _ajouter_client(
            db,
            utilisateur,
            donnees.type_compte,
            donnees.commune,
            donnees.adresse or "",
            donnees.nom_entreprise,
            donnees.contact_facturation,
        )
    if donnees.prestataire:
        _ajouter_prestataire(db, utilisateur, donnees, donnees.commune)
    consommer_preuve(db, ligne, utilisateur)
    jeton = ouvrir_session(db, utilisateur.id)
    db.commit()
    return utilisateur, jeton


def devenir_client(db: Session, utilisateur: Utilisateur, donnees: DevenirClient) -> Entreprise:
    if capacites.est_client(db, utilisateur):
        raise ErreurMetier(409, "deja_client", "Ce compte peut déjà publier des besoins")
    type_client = donnees.type_client or utilisateur.type_compte or TypeClient.PARTICULIER
    entreprise = _ajouter_client(
        db,
        utilisateur,
        type_client,
        donnees.commune,
        donnees.adresse,
        donnees.nom_entreprise,
        donnees.contact_facturation,
    )
    utilisateur.type_compte = utilisateur.type_compte or type_client
    db.commit()
    return entreprise


def devenir_prestataire(
    db: Session, utilisateur: Utilisateur, donnees: DevenirPrestataire
) -> Reparateur:
    if capacites.est_prestataire(db, utilisateur):
        raise ErreurMetier(409, "deja_prestataire", "Ce compte propose déjà ses services")
    reparateur = _ajouter_prestataire(db, utilisateur, donnees, None)
    db.commit()
    return reparateur


def modifier_profil(db: Session, utilisateur: Utilisateur, changements: dict) -> Utilisateur:
    for champ, valeur in changements.items():
        setattr(utilisateur, champ, valeur)
    db.commit()
    return utilisateur


def _ecrire_photo(stockage: Stockage, dossier: str, extension: str, contenu: bytes) -> str:
    cle = nouvelle_cle(dossier, extension)
    stockage.ecrire(cle, contenu)
    return cle


def changer_photo(
    db: Session, stockage: Stockage, utilisateur: Utilisateur, envoi: UploadFile
) -> Utilisateur:
    """Photo de profil. Celle d'un candidat prestataire devient aussi sa photo du visage.

    Chaque usage a son propre fichier : remplacer l'un n'efface jamais l'autre.
    """
    pret = preparer_photo(lire_envoi(envoi, get_settings().taille_max_photo_recue))
    anciennes: list[str] = []
    nouvelles = [
        _ecrire_photo(stockage, f"utilisateurs/{utilisateur.id}", pret.extension, pret.contenu)
    ]
    try:
        if utilisateur.photo_cle:
            anciennes.append(utilisateur.photo_cle)
        utilisateur.photo_cle = nouvelles[0]
        reparateur = (
            None if capacites.est_interne(utilisateur) else db.get(Reparateur, utilisateur.id)
        )
        if reparateur is not None and (
            reparateur.photo_cle is None or reparateur.statut in PHOTO_REPARATEUR_MODIFIABLE
        ):
            nouvelles.append(
                _ecrire_photo(
                    stockage, f"reparateurs/{utilisateur.id}", pret.extension, pret.contenu
                )
            )
            if reparateur.photo_cle:
                anciennes.append(reparateur.photo_cle)
            reparateur.photo_cle = nouvelles[1]
            reparateur.derniere_action_le = maintenant()
        db.commit()
    except Exception:
        for cle in nouvelles:
            stockage.supprimer(cle)
        raise
    for cle in anciennes:
        stockage.supprimer(cle)
    return utilisateur


def lire_photo(db: Session, stockage: Stockage, utilisateur_id: uuid.UUID) -> bytes:
    utilisateur = db.get(Utilisateur, utilisateur_id)
    if utilisateur is None or utilisateur.photo_cle is None:
        raise ErreurMetier(404, "photo_introuvable", "Pas de photo de profil")
    return stockage.lire(utilisateur.photo_cle)


def changer_numero_paiement(
    db: Session,
    utilisateur: Utilisateur,
    numero: str,
    code: str | None,
    moyen: MoyenMobile | None = None,
) -> Reparateur:
    """Numéro Mobile Money où BARA'CHAP verse les gains : confirmé par le code secret."""
    code_secret.verifier(db, utilisateur, code)
    reparateur = db.get(Reparateur, utilisateur.id)
    if reparateur is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    reparateur.numero_paiement = numero
    reparateur.moyen_paiement = moyen
    db.commit()
    return reparateur
