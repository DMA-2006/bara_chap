"""Devis : envoi, réponse du client, retrait, expiration et relance.

Tout se fait sous le verrou de la demande, relue ensuite : une acceptation, un refus et
une expiration simultanés se suivent.

Un devis initial fait avancer la demande. Un devis complémentaire la laisse EN_COURS ;
tant qu'il attend une réponse, le réparateur ne peut pas déclarer le travail terminé.
"""

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import verrouiller
from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.core.lots import Bilan, traiter_un_par_un
from app.modules.comptes.models import Entreprise, Role, Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis import effets, marge
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.devis.schemas import DevisCreation, Simulation
from app.modules.diagnostics import effets as diagnostics
from app.modules.diagnostics.models import EN_ATTENTE as DIAGNOSTIC_EN_ATTENTE
from app.modules.notifications import service as notifications
from app.modules.notifications.models import Evenement
from app.modules.offres import service as offres
from app.modules.offres.models import Offre, StatutOffre, TypeOffre
from app.modules.paiements import soldes

MOTIF_EXPIRATION = "Devis expiré sans réponse"
MOTIF_SANS_ACOMPTE = "Aucun acompte demandé"
MOTIF_DEJA_VERSE = "Acompte couvert par le diagnostic payé"


def _offre_non_disponible() -> ErreurMetier:
    return ErreurMetier(409, "offre_non_disponible", "Cette offre n'a pas de prix disponible")


def simuler(
    db: Session, demande_id: uuid.UUID, offre_id: uuid.UUID, prix_client: int | None
) -> Simulation:
    offre = offres.trouver(db, demande_id, offre_id)
    if offre.statut not in (StatutOffre.PROPOSEE, StatutOffre.RETENUE):
        raise _offre_non_disponible()
    regles = marge.charger(db)
    complement = offre.type == TypeOffre.COMPLEMENTAIRE
    visite = 0 if complement else soldes.cout_visite(db, demande_id, offre.reparateur_id)
    cout = offre.cout_total + visite
    resultat = Simulation(
        offre_id=offre.id,
        cout_main_oeuvre=offre.prix_main_oeuvre,
        cout_materiaux=offre.prix_materiaux,
        cout_visite=visite,
        cout_total=cout,
        prix_minimum=marge.prix_minimum(cout, regles, complement),
        prix_cible_bas=marge.prix_pour_taux(cout, regles.marge_cible_min_taux, regles),
        prix_cible_haut=marge.prix_maximum_pour_taux(cout, regles.marge_cible_max_taux, regles),
    )
    if prix_client is not None:
        resultat.prix_client = prix_client
        resultat.acompte = (
            0 if complement else marge.acompte(prix_client, offre.prix_materiaux, regles)
        )
        resultat.frais = marge.frais(prix_client, cout, regles)
        resultat.marge = prix_client - cout - resultat.frais
        resultat.taux_marge = marge.taux(resultat.marge, prix_client)
        resultat.respecte_le_minimum = prix_client >= resultat.prix_minimum
        resultat.dans_la_cible = resultat.prix_cible_bas <= prix_client <= resultat.prix_cible_haut
    return resultat


def envoyer(
    db: Session, demande_id: uuid.UUID, donnees: DevisCreation, auteur: Utilisateur
) -> Devis:
    """Retient une offre et envoie le prix au client (T03 pour le devis initial)."""
    demande = etats.verrouiller_demande(db, demande_id)
    acteur = etats.acteur_de(auteur.role)
    offre = offres.trouver(db, demande_id, donnees.offre_id)
    complement = offre.type == TypeOffre.COMPLEMENTAIRE
    if not complement:
        etats.verifier_transition(demande.statut, Statut.DEVIS_ENVOYE, acteur)
        diagnostic = diagnostics.actif(db, demande_id)
        if diagnostic and diagnostic.statut in DIAGNOSTIC_EN_ATTENTE:
            raise ErreurMetier(
                409,
                "diagnostic_en_attente",
                "Un diagnostic attend : le faire ou l'annuler avant d'envoyer le devis",
            )
    elif demande.statut != Statut.EN_COURS:
        raise ErreurMetier(
            409, "transition_interdite", "Un devis complémentaire se fait pendant les travaux"
        )
    elif donnees.objet is None:
        raise ErreurMetier(422, "objet_obligatoire", "Expliquer au client le travail en plus")
    if offre.statut != StatutOffre.PROPOSEE:  # RG1
        raise _offre_non_disponible()
    if not offre.reparateur.en_regle:
        raise ErreurMetier(409, "reparateur_non_valide", "Ce réparateur n'est pas validé et actif")

    regles = marge.charger(db)
    visite = 0 if complement else soldes.cout_visite(db, demande_id, offre.reparateur_id)
    cout = offre.cout_total + visite
    minimum = marge.prix_minimum(cout, regles, complement)
    sous_le_minimum = donnees.prix_client < minimum
    if sous_le_minimum:
        verifier_derogation(auteur, donnees.derogation_motif, minimum)

    envoi = maintenant()
    # Pas d'acompte sur un complément : il s'ajoute à la facture.
    acompte = 0 if complement else marge.acompte(donnees.prix_client, offre.prix_materiaux, regles)
    devis = Devis(
        demande_id=demande_id,
        offre=offre,
        type=TypeDevis(offre.type.value),
        objet=donnees.objet,
        prix_client=donnees.prix_client,
        acompte=acompte,
        cout_main_oeuvre=offre.prix_main_oeuvre,
        cout_materiaux=offre.prix_materiaux,
        cout_visite=visite,
        frais=marge.frais(donnees.prix_client, cout, regles),
        derogation_motif=donnees.derogation_motif if sous_le_minimum else None,
        derogation_par=auteur.id if sous_le_minimum else None,
        cree_par=auteur.id,
        cree_le=envoi,
        expire_le=envoi + timedelta(hours=regles.validite_heures),
    )
    offre.statut = StatutOffre.RETENUE
    db.add(devis)
    if not complement:
        etats.changer_statut(db, demande_id, Statut.DEVIS_ENVOYE, acteur, auteur.id)
    notifications.prevoir(db, demande_id, Evenement.DEVIS_ENVOYE)
    db.commit()
    return devis


def verifier_derogation(auteur: Utilisateur, motif: str | None, minimum: int) -> None:
    """Sous la marge minimale : un administrateur, avec un motif."""
    if motif is None:
        raise ErreurMetier(
            409,
            "marge_insuffisante",
            f"Marge sous le minimum : le prix client doit être d'au moins {minimum} F",
        )
    if auteur.role != Role.ADMIN:
        raise ErreurMetier(
            403, "derogation_reservee_admin", "Seul un administrateur peut déroger à la marge"
        )


def lister(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> list[Devis]:
    demandes.demande_accessible(db, demande_id, utilisateur)
    return list(
        db.scalars(
            select(Devis).where(Devis.demande_id == demande_id).order_by(Devis.cree_le, Devis.id)
        )
    )


def devis_en_attente(db: Session, demande_id: uuid.UUID) -> Devis | None:
    """Le devis envoyé sans réponse : la base n'en permet qu'un par demande."""
    return db.scalar(
        select(Devis)
        .where(Devis.demande_id == demande_id, Devis.statut == StatutDevis.ENVOYE)
        .execution_options(populate_existing=True)
    )


def _rendre_offre(db: Session, devis: Devis, statut: StatutOffre) -> None:
    offre = db.get_one(Offre, devis.offre_id, populate_existing=True)
    if offre.statut == StatutOffre.RETENUE:
        offre.statut = statut


def _clore_sans_accord(db: Session, devis: Devis) -> None:
    """Refus ou expiration : une consultation reste ouverte, un complément est abandonné."""
    initial = devis.type == TypeDevis.INITIAL
    _rendre_offre(db, devis, StatutOffre.PROPOSEE if initial else StatutOffre.REFUSEE)


def _expirer(db: Session, devis: Devis) -> None:
    """T05 par le système (RG4)."""
    devis.statut = StatutDevis.EXPIRE
    _clore_sans_accord(db, devis)
    if devis.type == TypeDevis.INITIAL:
        etats.changer_statut(
            db, devis.demande_id, Statut.DEVIS_REFUSE, Acteur.SYSTEME, None, MOTIF_EXPIRATION
        )


def expirer_si_echu(db: Session, demande_id: uuid.UUID) -> bool:
    """La demande doit être verrouillée. Ne fait pas commit()."""
    devis = devis_en_attente(db, demande_id)
    if devis is None or not devis.echu:
        return False
    _expirer(db, devis)
    return True


def expirer_les_devis_echus(db: Session) -> Bilan:
    """Pour la tâche planifiée : `traites` compte les devis expirés."""
    echues = db.scalars(
        select(Devis.demande_id).where(
            Devis.statut == StatutDevis.ENVOYE, Devis.expire_le <= maintenant()
        )
    ).all()

    def expirer(demande_id: uuid.UUID) -> bool:
        etats.verrouiller_demande(db, demande_id)
        return expirer_si_echu(db, demande_id)

    return traiter_un_par_un(db, echues, expirer)


def _devis_verrouille(
    db: Session, demande_id: uuid.UUID, devis_id: uuid.UUID
) -> tuple[Demande, Devis]:
    demande = etats.verrouiller_demande(db, demande_id)
    devis = db.scalar(
        select(Devis)
        .where(Devis.id == devis_id, Devis.demande_id == demande_id)
        .execution_options(populate_existing=True)
    )
    if devis is None:
        raise ErreurMetier(404, "devis_introuvable", "Devis introuvable")
    return demande, devis


def _exiger_en_attente(db: Session, demande: Demande, devis: Devis) -> None:
    if devis.echu:
        _expirer(db, devis)
        db.commit()
    if devis.statut == StatutDevis.EXPIRE:
        raise ErreurMetier(409, "devis_expire", "Ce devis a expiré")
    attendu = Statut.DEVIS_ENVOYE if devis.type == TypeDevis.INITIAL else Statut.EN_COURS
    if devis.statut != StatutDevis.ENVOYE or demande.statut != attendu:
        raise ErreurMetier(409, "devis_clos", "Ce devis n'attend plus de réponse")


def _exiger_sous_le_plafond(db: Session, demande: Demande, devis: Devis) -> None:
    """RG12 : ce que le client devrait après cet accord, une fois l'acompte versé."""
    # Un verrou par entreprise : deux accords simultanés ne passent pas ensemble.
    verrouiller(db, f"encours:{demande.entreprise_id}")
    entreprise = db.get_one(Entreprise, demande.entreprise_id, populate_existing=True)
    apres = soldes.encours(db, entreprise.id) + devis.prix_client - devis.acompte
    if apres > entreprise.plafond_encours:
        raise ErreurMetier(
            409,
            "plafond_encours_depasse",
            "Cet accord dépasse le montant que l'entreprise peut devoir : contacter BARA'CHAP",
        )


def accepter(db: Session, demande_id: uuid.UUID, devis_id: uuid.UUID, client: Utilisateur) -> Devis:
    """Accord du client (D1).

    Après un devis initial, la demande reste DEVIS_ENVOYE jusqu'à l'enregistrement de
    l'acompte (RG6). Le devis, lui, n'expire plus.
    """
    demandes.demande_accessible(db, demande_id, client)
    demande, devis = _devis_verrouille(db, demande_id, devis_id)
    if devis.statut == StatutDevis.ACCEPTE:  # renvoi après une coupure
        return devis
    _exiger_en_attente(db, demande, devis)
    _exiger_sous_le_plafond(db, demande, devis)
    devis.statut = StatutDevis.ACCEPTE
    devis.repondu_le = maintenant()
    if devis.type == TypeDevis.INITIAL:
        effets.ecarter_les_offres(db, demande_id, sauf=devis.offre_id)
        # Rien à attendre si aucun acompte n'est demandé, ou si le diagnostic le couvre.
        if soldes.solde_client(db, demande).net >= devis.acompte:
            motif = MOTIF_DEJA_VERSE if devis.acompte else MOTIF_SANS_ACOMPTE
            etats.changer_statut(db, demande_id, Statut.ACCEPTEE, Acteur.SYSTEME, None, motif)
    db.commit()
    return devis


def refuser(
    db: Session,
    demande_id: uuid.UUID,
    devis_id: uuid.UUID,
    client: Utilisateur,
    motif: str | None,
) -> Devis:
    """Refus du client (T05 pour le devis initial)."""
    demandes.demande_accessible(db, demande_id, client)
    demande, devis = _devis_verrouille(db, demande_id, devis_id)
    if devis.statut == StatutDevis.REFUSE:
        return devis
    _exiger_en_attente(db, demande, devis)
    devis.statut = StatutDevis.REFUSE
    devis.repondu_le = maintenant()
    devis.refus_motif = motif
    _clore_sans_accord(db, devis)
    if devis.type == TypeDevis.INITIAL:
        etats.changer_statut(db, demande_id, Statut.DEVIS_REFUSE, Acteur.CLIENT, client.id, motif)
    db.commit()
    return devis


def retirer(
    db: Session, demande_id: uuid.UUID, devis_id: uuid.UUID, auteur: Utilisateur, motif: str
) -> Devis:
    """T23 : reprendre un devis resté sans réponse. Son offre redevient disponible."""
    demande, devis = _devis_verrouille(db, demande_id, devis_id)
    if devis.statut == StatutDevis.RETIRE:
        return devis
    _exiger_en_attente(db, demande, devis)
    devis.statut = StatutDevis.RETIRE
    devis.retrait_motif = motif
    devis.retire_par = auteur.id
    _rendre_offre(db, devis, StatutOffre.PROPOSEE)
    if devis.type == TypeDevis.INITIAL:
        etats.changer_statut(
            db,
            demande_id,
            Statut.EN_QUALIFICATION,
            etats.acteur_de(auteur.role),
            auteur.id,
            motif,
        )
    db.commit()
    return devis


def relancer(db: Session, demande_id: uuid.UUID, auteur: Utilisateur) -> Demande:
    """T06 : revenir à la consultation après un refus ou une expiration."""
    demande = etats.verrouiller_demande(db, demande_id)
    expirer_si_echu(db, demande_id)
    # D'autres transitions mènent à EN_QUALIFICATION : la relance ne part que d'un refus.
    if demande.statut != Statut.DEVIS_REFUSE:
        raise ErreurMetier(
            409, "transition_interdite", "Seul un dossier au devis refusé se relance"
        )
    demande = etats.changer_statut(
        db, demande_id, Statut.EN_QUALIFICATION, etats.acteur_de(auteur.role), auteur.id
    )
    db.commit()
    return demande
