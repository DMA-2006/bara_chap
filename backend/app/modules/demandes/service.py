import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import verrouiller
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes import service as comptes
from app.modules.comptes.capacites import est_interne, role_client
from app.modules.comptes.models import MembreEntreprise, Utilisateur
from app.modules.demandes import etats
from app.modules.demandes.models import (
    SEQUENCE_REFERENCE,
    Annulation,
    Demande,
    Initiative,
    JournalStatut,
    Statut,
)
from app.modules.demandes.schemas import AjustementAnnulation, DemandeCreation, Localisation
from app.modules.devis import effets as devis
from app.modules.diagnostics import effets as diagnostics
from app.modules.diagnostics.models import EN_ATTENTE as DIAGNOSTIC_EN_ATTENTE
from app.modules.diagnostics.models import StatutDiagnostic
from app.modules.factures import effets as factures
from app.modules.interventions import effets as interventions
from app.modules.notifications import service as notifications
from app.modules.notifications.models import Evenement
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres
from app.modules.referentiel import dans_le_pays

# Avant les travaux. Ensuite, une annulation passe par un litige (T14 puis T19).
ANNULABLES = {
    Statut.NOUVELLE,
    Statut.EN_QUALIFICATION,
    Statut.DEVIS_ENVOYE,
    Statut.DEVIS_REFUSE,
    Statut.ACCEPTEE,
    Statut.AFFECTEE,
}
# Le lieu ne se change plus une fois les travaux commencés.
LIEU_MODIFIABLE = ANNULABLES
MOTIF_ANNULATION = "Demande annulée"


def _introuvable() -> ErreurMetier:
    return ErreurMetier(404, "demande_introuvable", "Demande introuvable")


def demande_accessible(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> Demande:
    """La demande, pour le personnel ou son client.

    Les autres reçoivent « introuvable » : on ne révèle pas qu'elle existe.
    """
    demande = db.get(Demande, demande_id)
    if demande is None:
        raise _introuvable()
    if est_interne(utilisateur):
        return demande
    # Un compte public n'y accède que comme client : membre de l'entreprise de la demande.
    if db.get(MembreEntreprise, (utilisateur.id, demande.entreprise_id)):
        return demande
    raise _introuvable()


def creer(db: Session, client: Utilisateur, donnees: DemandeCreation) -> tuple[Demande, bool]:
    """Renvoie (demande, créée). Un renvoi avec la même clé rend la demande existante."""
    verrouiller(db, f"demande:{client.id}:{donnees.cle_envoi}")
    existante = db.scalar(
        select(Demande).where(Demande.cree_par == client.id, Demande.cle_envoi == donnees.cle_envoi)
    )
    if existante:
        return existante, False

    entreprise = comptes.entreprise_de(db, client.id)
    if factures.impaye_bloquant(db, entreprise.id):  # RG11
        raise ErreurMetier(
            409,
            "impayes_bloquants",
            "Une facture reste impayée : la régler pour envoyer une nouvelle demande",
        )
    numero = db.scalar(select(SEQUENCE_REFERENCE.next_value()))
    demande = Demande(
        reference=f"BC-{maintenant().year}-{numero:06d}",
        entreprise=entreprise,
        cree_par=client.id,
        **donnees.model_dump(exclude={"commune"}),
        commune=donnees.commune or entreprise.commune,
    )
    db.add(demande)
    db.flush()
    etats.enregistrer_creation(db, demande, client.id)
    notifications.prevoir(db, demande.id, Evenement.NOUVELLE_DEMANDE)
    db.commit()
    return demande, True


def lister(
    db: Session,
    utilisateur: Utilisateur,
    statut: Statut | None,
    les_miennes: bool,
    limite: int,
    decalage: int,
) -> list[Demande]:
    requete = select(Demande).order_by(Demande.cree_le.desc(), Demande.id)
    if not est_interne(utilisateur):
        requete = requete.where(
            Demande.entreprise_id == comptes.entreprise_de(db, utilisateur.id).id
        )
    elif les_miennes:
        requete = requete.where(Demande.operateur_id == utilisateur.id)
    if statut:
        requete = requete.where(Demande.statut == statut)
    return list(db.scalars(requete.limit(limite).offset(decalage)))


def prendre_en_charge(db: Session, demande_id: uuid.UUID, operateur: Utilisateur) -> Demande:
    demande = etats.verrouiller_demande(db, demande_id)
    # Seule une demande nouvelle se prend en charge (T06 sera une action distincte).
    if demande.statut != Statut.NOUVELLE:
        raise ErreurMetier(409, "transition_interdite", "Cette demande est déjà prise en charge")
    demande = etats.changer_statut(
        db, demande_id, Statut.EN_QUALIFICATION, etats.acteur_de(operateur.role), operateur.id
    )
    demande.operateur_id = operateur.id
    db.commit()
    return demande


def _initiative(
    demande: Demande, utilisateur: Utilisateur, du_client: bool | None, visite_faite: bool
) -> Initiative:
    if not est_interne(utilisateur):
        return Initiative.CLIENT
    # Après l'affectation ou la visite de diagnostic, la réponse change ce que le client
    # paie : pas de valeur supposée.
    if du_client is None and (demande.statut == Statut.AFFECTEE or visite_faite):
        raise ErreurMetier(
            422,
            "initiative_obligatoire",
            "Préciser si le client demande l'annulation : a_la_demande_du_client",
        )
    return Initiative.CLIENT if du_client else Initiative.BARACHAP


def annuler(
    db: Session,
    demande_id: uuid.UUID,
    utilisateur: Utilisateur,
    motif: str | None,
    a_la_demande_du_client: bool | None = None,
) -> Demande:
    """T20 à T22. Gratuit avant l'affectation ; ensuite, des frais si le client annule (RG14).

    Un diagnostic déjà fait reste dû si le client annule. Pas encore fait, il est abandonné.
    Rien n'est remboursé ici : le montant à rendre apparaît, un administrateur le saisit.
    """
    demande_accessible(db, demande_id, utilisateur)
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut not in ANNULABLES:
        raise ErreurMetier(
            409, "transition_interdite", f"Une demande {demande.statut.value} ne s'annule pas"
        )
    diagnostic = diagnostics.actif(db, demande_id)
    visite_faite = diagnostic is not None and diagnostic.statut == StatutDiagnostic.REALISE
    initiative = _initiative(demande, utilisateur, a_la_demande_du_client, visite_faite)
    mission = interventions.active(db, demande_id) if demande.statut == Statut.AFFECTEE else None
    retenu = maximum = 0
    if mission and initiative == Initiative.CLIENT:
        retenu = parametres.lire(db, parametres.Cle.FRAIS_DEPLACEMENT_ANNULATION)
        # Un administrateur peut ajouter les matériaux qui ne se récupèrent pas.
        maximum = retenu + mission.cout_materiaux
    if visite_faite:
        # BARA'CHAP annule : rien n'est retenu, sauf décision d'un administrateur.
        maximum += diagnostic.prix_client
        if initiative == Initiative.CLIENT:
            retenu += diagnostic.prix_client

    demande = etats.changer_statut(
        db,
        demande_id,
        Statut.ANNULEE,
        etats.acteur_de(role_client(utilisateur)),
        utilisateur.id,
        motif,
    )
    if mission:
        interventions.retirer(db, mission, motif or MOTIF_ANNULATION)
    devis.a_l_annulation(db, demande_id)
    if diagnostic and diagnostic.statut in DIAGNOSTIC_EN_ATTENTE:
        diagnostics.annuler(diagnostic, motif or MOTIF_ANNULATION)
    db.add(
        Annulation(
            demande_id=demande_id,
            initiative=initiative,
            montant_retenu=retenu,
            retenue_max=maximum,
            decidee_par=utilisateur.id,
        )
    )
    db.commit()
    return demande


def annulation(
    db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur
) -> tuple[Annulation, soldes.SoldeClient]:
    demande = demande_accessible(db, demande_id, utilisateur)
    trouvee = db.get(Annulation, demande_id)
    if trouvee is None:
        raise ErreurMetier(404, "annulation_introuvable", "Aucune annulation sur cette demande")
    return trouvee, soldes.solde_client(db, demande)


def indemnite_accordee(db: Session, demande_id: uuid.UUID) -> int:
    return sum(i.indemnite for i in soldes.interventions_de(db, demande_id) if i.annulee_le)


def ajuster_annulation(
    db: Session, demande_id: uuid.UUID, ajustement: AjustementAnnulation
) -> Annulation:
    """Matériaux non récupérables, indemnité du réparateur, ou erreur d'arbitrage."""
    etats.verrouiller_demande(db, demande_id)
    trouvee = db.get(Annulation, demande_id, populate_existing=True)
    if trouvee is None:
        raise ErreurMetier(404, "annulation_introuvable", "Aucune annulation sur cette demande")
    if ajustement.montant_retenu_client > trouvee.retenue_max:
        raise ErreurMetier(
            409,
            "retenue_excessive",
            f"Le montant retenu ne peut pas dépasser {trouvee.retenue_max} F",
        )
    if ajustement.indemnite_reparateur is not None:
        retirees = [i for i in soldes.interventions_de(db, demande_id) if i.annulee_le]
        if not retirees:
            raise ErreurMetier(409, "aucune_mission", "Aucun réparateur n'est à indemniser")
        derniere = max(retirees, key=lambda i: i.annulee_le)
        if ajustement.indemnite_reparateur > derniere.cout_total:
            raise ErreurMetier(
                409,
                "indemnite_excessive",
                f"L'indemnité ne peut pas dépasser {derniere.cout_total} F",
            )
        derniere.indemnite = ajustement.indemnite_reparateur
    trouvee.montant_retenu = ajustement.montant_retenu_client
    trouvee.ajustement_motif = ajustement.motif
    db.commit()
    return trouvee


def localiser(
    db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur, lieu: Localisation
) -> Demande:
    """Remplace le lieu et le contact sur place."""
    demande_accessible(db, demande_id, utilisateur)
    demande = etats.verrouiller_demande(db, demande_id)
    if demande.statut not in LIEU_MODIFIABLE:
        raise ErreurMetier(
            409, "localisation_figee", "Le lieu ne peut plus être modifié à ce stade"
        )
    if lieu.latitude is not None and not dans_le_pays(lieu.latitude, lieu.longitude):
        raise ErreurMetier(
            422,
            "position_hors_pays",
            "Cette position est hors de la Côte d'Ivoire : envoyer une position sur place, "
            "ou seulement l'adresse",
        )
    for champ, valeur in lieu.model_dump().items():
        setattr(demande, champ, valeur)
    db.commit()
    return demande


def journal(db: Session, demande_id: uuid.UUID) -> list[JournalStatut]:
    if db.get(Demande, demande_id) is None:
        raise _introuvable()
    return list(
        db.scalars(
            select(JournalStatut)
            .where(JournalStatut.demande_id == demande_id)
            .order_by(JournalStatut.id)
        )
    )
