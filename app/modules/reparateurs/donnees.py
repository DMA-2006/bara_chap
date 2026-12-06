"""Données sensibles des réparateurs : trace des consultations et durée de conservation."""

import uuid
from datetime import timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.core.stockage import Stockage
from app.modules.parametres import service as parametres
from app.modules.reparateurs import service
from app.modules.reparateurs.models import (
    ConsultationDonnees,
    ObjetConsulte,
    Reparateur,
    StatutReparateur,
)


def noter(
    db: Session,
    auteur_id: uuid.UUID,
    reparateur_id: uuid.UUID,
    objet: ObjetConsulte,
    preuve_id: uuid.UUID | None = None,
) -> None:
    """Enregistré avant la réponse : rien ne se consulte sans trace."""
    db.add(
        ConsultationDonnees(
            auteur_id=auteur_id, reparateur_id=reparateur_id, objet=objet, preuve_id=preuve_id
        )
    )
    db.commit()


def lister_consultations(
    db: Session, reparateur_id: uuid.UUID | None, limite: int, decalage: int
) -> list[ConsultationDonnees]:
    requete = select(ConsultationDonnees).order_by(
        ConsultationDonnees.cree_le.desc(), ConsultationDonnees.id
    )
    if reparateur_id:
        requete = requete.where(ConsultationDonnees.reparateur_id == reparateur_id)
    return list(db.scalars(requete.limit(limite).offset(decalage)))


def _a_effacer(db: Session):
    """Inscriptions en ligne jamais admises, sans suite, qui gardent encore quelque chose."""
    jours = parametres.lire(db, parametres.Cle.CONSERVATION_CANDIDATURE_JOURS)
    return (
        Reparateur.inscrit_le.is_not(None),
        Reparateur.statut.in_((StatutReparateur.EN_ATTENTE, StatutReparateur.REFUSE)),
        Reparateur.derniere_action_le < maintenant() - timedelta(days=jours),
        or_(
            Reparateur.photo_cle.is_not(None),
            Reparateur.piece_identite_cle.is_not(None),
            Reparateur.reference_nom.is_not(None),
            Reparateur.reference_telephone.is_not(None),
            Reparateur.preuves.any(),
        ),
    )


def effacer_les_candidatures_abandonnees(db: Session, stockage: Stockage) -> Bilan:
    """Documents et référence disparaissent. Le compte reste : le candidat peut recommencer."""

    def effacer(reparateur_id: uuid.UUID) -> int:
        reparateur = service.verrouiller(db, reparateur_id)
        # Revérifié sous verrou : le candidat a pu revenir entre-temps.
        encore = select(Reparateur.utilisateur_id).where(
            Reparateur.utilisateur_id == reparateur_id, *_a_effacer(db)
        )
        if db.scalar(encore) is None:
            return 0
        cles = [reparateur.photo_cle, reparateur.piece_identite_cle]
        cles += [preuve.fichier_cle for preuve in reparateur.preuves]
        # Les fichiers d'abord : si la suite échoue, le prochain passage la reprend.
        for cle in filter(None, cles):
            stockage.supprimer(cle)
        reparateur.photo_cle = reparateur.piece_identite_cle = None
        reparateur.reference_nom = reparateur.reference_telephone = None
        reparateur.identite_verifiee_le = None
        reparateur.preuves.clear()
        return 1

    abandonnees = db.scalars(select(Reparateur.utilisateur_id).where(*_a_effacer(db))).all()
    return traiter_un_par_un(db, abandonnees, effacer)
