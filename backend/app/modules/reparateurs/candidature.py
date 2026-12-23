"""Le candidat réparateur constitue son dossier, puis l'envoie à l'administrateur."""

import uuid

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.core.fichiers import lire_envoi, preparer_photo
from app.core.horloge import maintenant
from app.core.stockage import Stockage, nouvelle_cle
from app.modules.reparateurs import service
from app.modules.reparateurs.models import (
    PreuveMetier,
    Reparateur,
    StatutReparateur,
    TypePreuve,
)
from app.modules.reparateurs.schemas import Candidature, CandidatureAdmin

PREUVES_MAX = 8
MODIFIABLES = (StatutReparateur.EN_ATTENTE, StatutReparateur.REFUSE)


def _modifiable(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    """Fiche verrouillée, tant que le dossier est entre les mains du candidat."""
    reparateur = service.verrouiller(db, reparateur_id)
    if reparateur.statut == StatutReparateur.A_EXAMINER:
        raise ErreurMetier(409, "dossier_en_examen", "Le dossier est en cours d'examen")
    if reparateur.statut not in MODIFIABLES:
        raise ErreurMetier(409, "dossier_ferme", "Le dossier ne se modifie plus ici")
    # Enregistré avec le geste qui suit : repousse l'effacement des documents.
    reparateur.derniere_action_le = maintenant()
    return reparateur


def _champs(reparateur: Reparateur, schema: type[Candidature]) -> dict:
    champs = {nom: getattr(reparateur, nom) for nom in schema.model_fields if nom != "manques"}
    champs["manques"] = service.manques(reparateur)
    return champs


def vue(reparateur: Reparateur) -> Candidature:
    return Candidature.model_validate(_champs(reparateur, Candidature), from_attributes=True)


def vue_admin(reparateur: Reparateur) -> CandidatureAdmin:
    return CandidatureAdmin.model_validate(
        _champs(reparateur, CandidatureAdmin), from_attributes=True
    )


def modifier(db: Session, reparateur_id: uuid.UUID, changements: dict) -> Reparateur:
    reparateur = _modifiable(db, reparateur_id)
    for champ, valeur in changements.items():
        setattr(reparateur, champ, valeur)
    if reparateur.reference_telephone == reparateur.telephone:
        raise ErreurMetier(409, "reference_invalide", "La référence doit être une autre personne")
    db.commit()
    return reparateur


def envoyer_document(
    db: Session,
    stockage: Stockage,
    reparateur_id: uuid.UUID,
    document: service.Document,
    envoi: UploadFile,
) -> Reparateur:
    reparateur = _modifiable(db, reparateur_id)
    if document == service.Document.PIECE_IDENTITE:
        # La vérification portait sur l'ancienne pièce.
        reparateur.identite_verifiee_le = None
    return service.enregistrer_document(db, stockage, reparateur_id, document, envoi)


def ajouter_preuve(
    db: Session,
    stockage: Stockage,
    reparateur_id: uuid.UUID,
    cle_envoi: uuid.UUID,
    type_: TypePreuve,
    envoi: UploadFile,
) -> tuple[PreuveMetier, bool]:
    """Renvoie (preuve, créée). Un envoi répété rend la preuve déjà reçue."""
    service.verrouiller(db, reparateur_id)
    deja = db.scalar(
        select(PreuveMetier).where(
            PreuveMetier.reparateur_id == reparateur_id, PreuveMetier.cle_envoi == cle_envoi
        )
    )
    if deja:
        return deja, False
    reparateur = _modifiable(db, reparateur_id)
    if len(reparateur.preuves) >= PREUVES_MAX:
        raise ErreurMetier(409, "trop_de_preuves", f"{PREUVES_MAX} preuves au maximum")

    contenu = lire_envoi(envoi, get_settings().taille_max_photo_recue)
    # Le texte d'un diplôme doit rester lisible.
    pret = preparer_photo(contenu, dimension_max=2400, octets_max=900 * 1024)
    cle = nouvelle_cle(f"reparateurs/{reparateur_id}/preuves", pret.extension)
    stockage.ecrire(cle, pret.contenu)
    preuve = PreuveMetier(cle_envoi=cle_envoi, type=type_, fichier_cle=cle)
    try:
        reparateur.preuves.append(preuve)
        db.commit()
    except Exception:
        stockage.supprimer(cle)
        raise
    return preuve, True


def _preuve(reparateur: Reparateur, preuve_id: uuid.UUID) -> PreuveMetier:
    for preuve in reparateur.preuves:
        if preuve.id == preuve_id:
            return preuve
    raise ErreurMetier(404, "preuve_introuvable", "Preuve introuvable")


def retirer_preuve(
    db: Session, stockage: Stockage, reparateur_id: uuid.UUID, preuve_id: uuid.UUID
) -> Reparateur:
    reparateur = _modifiable(db, reparateur_id)
    preuve = _preuve(reparateur, preuve_id)
    cle = preuve.fichier_cle
    reparateur.preuves.remove(preuve)
    db.commit()
    stockage.supprimer(cle)
    return reparateur


def lire_preuve(
    db: Session, stockage: Stockage, reparateur_id: uuid.UUID, preuve_id: uuid.UUID
) -> bytes:
    return stockage.lire(_preuve(service.trouver(db, reparateur_id), preuve_id).fichier_cle)


def envoyer(db: Session, reparateur_id: uuid.UUID) -> Reparateur:
    reparateur = service.verrouiller(db, reparateur_id)
    if reparateur.statut == StatutReparateur.A_EXAMINER:
        return reparateur  # renvoi
    reparateur = _modifiable(db, reparateur_id)
    absents = service.manques(reparateur)
    if absents:
        raise ErreurMetier(409, "dossier_incomplet", f"Il manque : {', '.join(absents)}")
    reparateur.statut = StatutReparateur.A_EXAMINER
    reparateur.envoye_le = maintenant()
    reparateur.motif_refus = None
    db.commit()
    return reparateur
