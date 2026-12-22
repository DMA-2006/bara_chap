import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.modules.auth.sessions import revoquer_sessions
from app.modules.comptes.models import Entreprise, MembreEntreprise, Role, Utilisateur
from app.modules.comptes.schemas import EntrepriseCreation
from app.modules.parametres import service as parametres


def _email_deja_pris() -> ErreurMetier:
    return ErreurMetier(409, "email_deja_utilise", "Cette adresse e-mail a déjà un compte")


def trouver_par_email(db: Session, email: str) -> Utilisateur | None:
    return db.scalar(select(Utilisateur).where(Utilisateur.email == email))


def ajouter_utilisateur(
    db: Session, email: str, telephone: str, nom: str, role: Role
) -> Utilisateur:
    """Ajoute sans valider : l'appelant fait commit()."""
    if trouver_par_email(db, email):
        raise _email_deja_pris()
    utilisateur = Utilisateur(email=email, telephone=telephone, nom=nom, role=role)
    db.add(utilisateur)
    try:
        db.flush()
    except IntegrityError as erreur:
        # Deux créations simultanées : la contrainte d'unicité tranche.
        db.rollback()
        raise _email_deja_pris() from erreur
    return utilisateur


def ajouter_entreprise(
    db: Session, utilisateur: Utilisateur, donnees: EntrepriseCreation
) -> Entreprise:
    entreprise = Entreprise(
        **donnees.model_dump(exclude={"fonction"}),
        plafond_encours=parametres.lire(db, parametres.Cle.PLAFOND_ENCOURS_DEFAUT),
    )
    entreprise.membres.append(MembreEntreprise(utilisateur=utilisateur, fonction=donnees.fonction))
    db.add(entreprise)
    db.flush()
    return entreprise


def entreprise_de(db: Session, utilisateur_id: uuid.UUID) -> Entreprise:
    # Le MVP gère une seule personne et une seule entreprise par compte client.
    entreprise = db.scalar(
        select(Entreprise)
        .join(MembreEntreprise)
        .where(MembreEntreprise.utilisateur_id == utilisateur_id)
        .order_by(Entreprise.cree_le)
        .limit(1)
    )
    if entreprise is None:
        raise ErreurMetier(404, "entreprise_introuvable", "Entreprise introuvable")
    return entreprise


def contact_client(
    db: Session, entreprise_id: uuid.UUID, auteur_id: uuid.UUID
) -> Utilisateur | None:
    """À qui écrire pour un dossier : la personne qui l'a ouvert, sinon un autre compte actif
    de l'entreprise."""
    membres = db.scalars(
        select(Utilisateur)
        .join(MembreEntreprise, MembreEntreprise.utilisateur_id == Utilisateur.id)
        .where(MembreEntreprise.entreprise_id == entreprise_id, Utilisateur.actif)
        .order_by(Utilisateur.cree_le, Utilisateur.id)
    ).all()
    auteur = next((membre for membre in membres if membre.id == auteur_id), None)
    return auteur or next(iter(membres), None)


def trouver_entreprise(db: Session, entreprise_id: uuid.UUID) -> Entreprise:
    entreprise = db.get(Entreprise, entreprise_id)
    if entreprise is None:
        raise ErreurMetier(404, "entreprise_introuvable", "Entreprise introuvable")
    return entreprise


def lister_entreprises(db: Session, limite: int, decalage: int) -> list[Entreprise]:
    requete = select(Entreprise).order_by(Entreprise.nom, Entreprise.id)
    return list(db.scalars(requete.limit(limite).offset(decalage)))


def modifier_entreprise(db: Session, entreprise: Entreprise, changements: dict) -> Entreprise:
    for champ, valeur in changements.items():
        setattr(entreprise, champ, valeur)
    db.commit()
    return entreprise


def lister_utilisateurs(
    db: Session, role: Role | None, limite: int, decalage: int, recherche: str | None = None
) -> list[Utilisateur]:
    requete = select(Utilisateur).order_by(Utilisateur.nom, Utilisateur.id)
    if role:
        requete = requete.where(Utilisateur.role == role)
    if recherche and (mots := recherche.strip()):
        # Les jokers saisis sont pris à la lettre ; paramètre lié, aucune injection possible.
        motif = "%" + mots.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        chiffres = "".join(c for c in mots if c.isdigit())
        conditions = [
            Utilisateur.nom.ilike(motif, escape="\\"),
            Utilisateur.email.ilike(motif, escape="\\"),
        ]
        if len(chiffres) >= 4:
            conditions.append(Utilisateur.telephone.contains(chiffres))
        requete = requete.where(or_(*conditions))
    return list(db.scalars(requete.limit(limite).offset(decalage)))


def compter_utilisateurs(db: Session) -> dict:
    lignes = db.execute(select(Utilisateur.role, func.count()).group_by(Utilisateur.role)).all()
    par_role = {role: 0 for role in Role} | {role: nombre for role, nombre in lignes}
    desactives = db.scalar(
        select(func.count()).select_from(Utilisateur).where(Utilisateur.actif.is_(False))
    )
    return {"total": sum(par_role.values()), "par_role": par_role, "desactives": desactives or 0}


def modifier_utilisateur(
    db: Session, utilisateur_id: uuid.UUID, changements: dict, auteur: Utilisateur
) -> Utilisateur:
    utilisateur = db.get(Utilisateur, utilisateur_id)
    if utilisateur is None:
        raise ErreurMetier(404, "utilisateur_introuvable", "Utilisateur introuvable")
    desactivation = changements.get("actif") is False
    # Un administrateur ne peut pas se couper l'accès par erreur.
    if desactivation and utilisateur.id == auteur.id:
        raise ErreurMetier(409, "auto_desactivation", "Impossible de désactiver son propre compte")
    for champ, valeur in changements.items():
        setattr(utilisateur, champ, valeur)
    if desactivation:
        revoquer_sessions(db, utilisateur.id)
    db.commit()
    return utilisateur
