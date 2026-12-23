"""Émission des factures (T11), numérotées sans trou, et leur lecture."""

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import ErreurMetier
from app.core.horloge import maintenant
from app.modules.comptes import service as comptes
from app.modules.comptes.capacites import est_interne
from app.modules.comptes.models import Utilisateur
from app.modules.demandes import etats
from app.modules.demandes import service as demandes
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, Statut
from app.modules.devis.models import Devis, StatutDevis
from app.modules.factures import effets
from app.modules.factures.models import CompteurFacture, Facture, StatutFacture
from app.modules.factures.schemas import FactureLue
from app.modules.paiements import soldes
from app.modules.parametres import service as parametres


def _rang_suivant(db: Session, annee: int) -> int:
    """Numérotation continue : la ligne reste verrouillée jusqu'à l'enregistrement.

    Une émission qui échoue annule aussi l'incrément : aucun numéro n'est perdu.
    """
    ajout = insert(CompteurFacture).values(annee=annee, dernier=1)
    return db.scalar(
        ajout.on_conflict_do_update(
            index_elements=[CompteurFacture.annee],
            set_={"dernier": CompteurFacture.dernier + 1},
        ).returning(CompteurFacture.dernier)
    )


def _lignes(db: Session, demande: Demande) -> list[dict]:
    """Un devis accepté par ligne, dans l'ordre des accords."""
    devis = db.scalars(
        select(Devis)
        .where(Devis.demande_id == demande.id, Devis.statut == StatutDevis.ACCEPTE)
        .order_by(Devis.repondu_le, Devis.id)
        .execution_options(populate_existing=True)
    )
    intitule = f"Intervention {demande.categorie.replace('_', ' ')} — {demande.reference}"
    # Un complément a toujours un objet ; le devis initial en a rarement un.
    return [{"libelle": d.objet or intitule, "montant": d.prix_client} for d in devis]


def emettre(db: Session, demande_id: uuid.UUID, admin: Utilisateur) -> tuple[Facture, bool]:
    """T11. Renvoie (facture, créée) : une demande n'a qu'une facture."""
    demande = etats.verrouiller_demande(db, demande_id)
    existante = effets.facture_de(db, demande_id)
    if existante:
        return existante, False
    if demande.statut != Statut.VALIDEE:
        raise ErreurMetier(409, "transition_interdite", "Seul un travail validé se facture")

    lignes = _lignes(db, demande)
    entreprise = demande.entreprise
    emission = maintenant()
    delai = parametres.lire(db, parametres.Cle.DELAI_PAIEMENT_CLIENT_JOURS)
    rang = _rang_suivant(db, emission.year)
    facture = Facture(
        annee=emission.year,
        rang=rang,
        numero=f"F-{emission.year}-{rang:06d}",
        demande_id=demande_id,
        montant=sum(ligne["montant"] for ligne in lignes),
        client_nom=entreprise.nom,
        client_adresse=entreprise.adresse,
        client_contact=entreprise.contact_facturation,
        lignes=lignes,
        emise_par=admin.id,
        emise_le=emission,
        echeance_le=emission + timedelta(days=delai),
    )
    db.add(facture)
    etats.changer_statut(db, demande_id, Statut.FACTUREE, Acteur.ADMIN, admin.id)
    # Tout peut déjà avoir été versé : la facture est alors payée à son émission (T12).
    effets.suivre_le_paiement(db, demande, admin.id)
    db.commit()
    return facture, True


def vue(db: Session, facture: Facture) -> FactureLue:
    demande = db.get_one(Demande, facture.demande_id)
    solde = soldes.solde_client(db, demande)
    return FactureLue(
        **{
            nom: getattr(facture, nom)
            for nom in FactureLue.model_fields
            if nom not in ("reference", "deja_paye", "reste_a_payer")
        },
        reference=demande.reference,
        deja_paye=min(solde.net, facture.montant),
        reste_a_payer=solde.reste,
    )


def de_la_demande(db: Session, demande_id: uuid.UUID, utilisateur: Utilisateur) -> Facture:
    demandes.demande_accessible(db, demande_id, utilisateur)
    facture = effets.facture_de(db, demande_id)
    if facture is None:
        raise ErreurMetier(404, "facture_introuvable", "Aucune facture sur cette demande")
    return facture


def lister(
    db: Session,
    utilisateur: Utilisateur,
    statut: StatutFacture | None,
    limite: int,
    decalage: int,
) -> list[Facture]:
    """Le client voit les factures de son entreprise, le personnel les voit toutes."""
    requete = select(Facture).order_by(Facture.annee.desc(), Facture.rang.desc())
    if not est_interne(utilisateur):
        entreprise = comptes.entreprise_de(db, utilisateur.id)
        requete = requete.join(Demande, Demande.id == Facture.demande_id).where(
            Demande.entreprise_id == entreprise.id
        )
    if statut == StatutFacture.PAYEE:
        requete = requete.where(Facture.payee_le.is_not(None))
    elif statut:
        en_retard = Facture.echeance_le < maintenant()
        requete = requete.where(
            Facture.payee_le.is_(None),
            en_retard if statut == StatutFacture.EN_RETARD else ~en_retard,
        )
    return list(db.scalars(requete.limit(limite).offset(decalage)))
