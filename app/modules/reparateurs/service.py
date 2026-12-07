import uuid
from enum import StrEnum

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import lire_envoi, preparer_photo
from app.core.horloge import maintenant
from app.core.stockage import Stockage, nouvelle_cle
from app.modules.comptes import service as comptes
from app.modules.comptes.models import Role, Utilisateur
from app.modules.referentiel import Commune, Metier
from app.modules.reparateurs.models import Reparateur, StatutReparateur
from app.modules.reparateurs.schemas import ReparateurCreation


def trouver(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    reparateur = db.get(Reparateur, reparateur_id)
    if reparateur is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    return reparateur


def creer(db: Session, donnees: ReparateurCreation) -> Reparateur:
    utilisateur = comptes.ajouter_utilisateur(
        db, donnees.email, donnees.telephone, donnees.nom, Role.REPARATEUR
    )
    reparateur = Reparateur(
        utilisateur=utilisateur, **donnees.model_dump(exclude={"email", "telephone", "nom"})
    )
    db.add(reparateur)
    db.commit()
    return reparateur


def lister(
    db: Session,
    statut: StatutReparateur | None,
    metier: Metier | None,
    commune: Commune | None,
    limite: int,
    decalage: int,
) -> list[Reparateur]:
    requete = (
        select(Reparateur)
        .join(Reparateur.utilisateur)
        .order_by(Utilisateur.nom, Reparateur.utilisateur_id)
    )
    if statut:
        requete = requete.where(Reparateur.statut == statut)
    if metier:
        requete = requete.where(Reparateur.metiers.contains([metier.value]))
    if commune:
        requete = requete.where(Reparateur.communes.contains([commune.value]))
    return list(db.scalars(requete.limit(limite).offset(decalage)))


def modifier(db: Session, reparateur_id: uuid.UUID, changements: dict) -> Reparateur:
    reparateur = trouver(db, reparateur_id)
    for champ, valeur in changements.items():
        setattr(reparateur, champ, valeur)
    db.commit()
    return reparateur


class Document(StrEnum):
    PHOTO = "photo"
    PIECE_IDENTITE = "piece_identite"


def enregistrer_document(
    db: Session,
    stockage: Stockage,
    reparateur_id: uuid.UUID,
    document: Document,
    envoi: UploadFile,
) -> Reparateur:
    reparateur = trouver(db, reparateur_id)
    contenu = lire_envoi(envoi, get_settings().taille_max_photo_recue)
    if document == Document.PIECE_IDENTITE:
        # Le texte d'une pièce d'identité doit rester lisible.
        pret = preparer_photo(contenu, dimension_max=2400, octets_max=900 * 1024)
    else:
        pret = preparer_photo(contenu)
    colonne = f"{document.value}_cle"
    ancienne = getattr(reparateur, colonne)
    cle = nouvelle_cle(f"reparateurs/{reparateur_id}", pret.extension)
    stockage.ecrire(cle, pret.contenu)
    try:
        setattr(reparateur, colonne, cle)
        db.commit()
    except Exception:
        stockage.supprimer(cle)
        raise
    if ancienne:
        stockage.supprimer(ancienne)
    return reparateur


def lire_document(
    db: Session, stockage: Stockage, reparateur_id: uuid.UUID, document: Document
) -> bytes:
    cle = getattr(trouver(db, reparateur_id), f"{document.value}_cle")
    if cle is None:
        raise ErreurMetier(404, "fichier_introuvable", "Fichier introuvable")
    return stockage.lire(cle)


def verrouiller(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    """Le candidat et l'administrateur ne modifient pas la fiche en même temps."""
    reparateur = db.scalar(
        select(Reparateur)
        .where(Reparateur.utilisateur_id == reparateur_id)
        .with_for_update(of=Reparateur)
        .execution_options(populate_existing=True)
    )
    if reparateur is None:
        raise ErreurMetier(404, "reparateur_introuvable", "Réparateur introuvable")
    return reparateur


def manques(reparateur: Reparateur) -> list[str]:
    """Ce qu'il faut à une inscription en ligne pour être examinée."""
    absents = []
    if not reparateur.a_une_photo:
        absents.append("photo du visage")
    if not reparateur.a_une_piece_identite:
        absents.append("pièce d'identité")
    if not reparateur.preuves:
        absents.append("preuve du métier")
    if not (reparateur.reference_nom and reparateur.reference_telephone):
        absents.append("référence")
    return absents


def valider(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    reparateur = verrouiller(db, reparateur_id)
    en_ligne = reparateur.inscrit_le is not None
    # On ne valide que ce que le candidat a envoyé : sinon il peut encore le modifier.
    if en_ligne and reparateur.statut in (StatutReparateur.EN_ATTENTE, StatutReparateur.REFUSE):
        raise ErreurMetier(409, "dossier_non_envoye", "Le candidat n'a pas envoyé son dossier")
    absents = manques(reparateur) if en_ligne else []
    if reparateur.contrat_signe_le is None:
        absents.append("contrat signé")
    if reparateur.identite_verifiee_le is None:
        absents.append("pièce d'identité vérifiée")
    if absents:
        raise ErreurMetier(
            409, "dossier_incomplet", f"Validation impossible, il manque : {', '.join(absents)}"
        )
    reparateur.statut = StatutReparateur.VALIDE
    reparateur.motif_refus = None
    db.commit()
    return reparateur


def refuser(db: Session, reparateur_id: uuid.UUID, motif: str) -> Reparateur:
    reparateur = verrouiller(db, reparateur_id)
    refusables = (
        StatutReparateur.EN_ATTENTE,
        StatutReparateur.A_EXAMINER,
        StatutReparateur.REFUSE,
    )
    if reparateur.statut not in refusables:
        # Un réparateur déjà admis se suspend.
        raise ErreurMetier(409, "refus_impossible", "Ce réparateur a déjà été admis")
    reparateur.statut = StatutReparateur.REFUSE
    reparateur.motif_refus = motif
    reparateur.envoye_le = None
    # Le délai de conservation repart : le candidat a le temps de corriger.
    reparateur.derniere_action_le = maintenant()
    db.commit()
    return reparateur


def suspendre(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    reparateur = trouver(db, reparateur_id)
    reparateur.statut = StatutReparateur.SUSPENDU
    db.commit()
    return reparateur
