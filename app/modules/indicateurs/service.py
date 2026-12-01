"""Les dix indicateurs de la section 11, calculés sur un mois, sans aucune saisie.

Chaque indicateur rattache un dossier au mois d'un événement précis : voir
docs/indicateurs.md, à tenir à jour avec ce module.
"""

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from statistics import fmean, median

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.horloge import maintenant
from app.modules.demandes.models import Demande, JournalStatut, Statut
from app.modules.devis.models import Devis, StatutDevis, TypeDevis
from app.modules.factures.models import Facture
from app.modules.garantie.models import RetourGarantie, StatutRetour
from app.modules.indicateurs.schemas import Famille, Indicateur, Sens, TableauDeBord, Unite
from app.modules.interventions.models import Intervention
from app.modules.paiements import finances
from app.modules.parametres import service as parametres
from app.modules.parametres.service import Cle
from app.modules.reparateurs.models import Reparateur, StatutReparateur

# « Clients qui refont une demande sous 60 jours ».
DELAI_DE_RETOUR = timedelta(days=60)


@dataclass(frozen=True)
class Periode:
    debut: datetime
    fin: datetime  # exclue
    instant: datetime

    @property
    def en_cours(self) -> bool:
        return self.instant < self.fin

    def contient(self, colonne) -> tuple:
        return (colonne >= self.debut, colonne < self.fin)


@dataclass(frozen=True)
class Mesure:
    valeur: float | None
    base: int
    en_attente: int = 0
    # Peut encore changer, même une fois le mois terminé.
    provisoire: bool = False
    montant_moyen: int | None = None


def _pour_mille(partie: int, total: int) -> float | None:
    return round(partie * 1000 / total) if total else None


def _premiers_passages(statut: Statut):
    """Pour chaque demande, la première fois qu'elle a atteint ce statut."""
    return (
        select(JournalStatut.demande_id, func.min(JournalStatut.cree_le))
        .where(JournalStatut.nouveau_statut == statut)
        .group_by(JournalStatut.demande_id)
    )


def _passages_du_mois(db: Session, statut: Statut, periode: Periode) -> dict[uuid.UUID, datetime]:
    premier = func.min(JournalStatut.cree_le)
    requete = _premiers_passages(statut).having(*periode.contient(premier))
    return dict(db.execute(requete).all())


def _passages_de(db: Session, statut: Statut, demandes) -> dict[uuid.UUID, datetime]:
    requete = _premiers_passages(statut).where(JournalStatut.demande_id.in_(demandes))
    return dict(db.execute(requete).all())


def _statuts(db: Session, demandes) -> dict[uuid.UUID, Statut]:
    requete = select(Demande.id, Demande.statut).where(Demande.id.in_(demandes))
    return dict(db.execute(requete).all())


# Demande


def _demandes_recues(db: Session, periode: Periode) -> Mesure:
    requete = select(func.count()).select_from(Demande)
    nombre = db.scalar(requete.where(*periode.contient(Demande.cree_le)))
    return Mesure(nombre, nombre)


def _acceptation(db: Session, periode: Periode) -> Mesure:
    """Devis initiaux envoyés dans le mois. Un devis retiré pour être corrigé ne compte pas."""
    envoyes = db.scalars(
        select(Devis).where(
            Devis.type == TypeDevis.INITIAL,
            Devis.statut != StatutDevis.RETIRE,
            *periode.contient(Devis.cree_le),
        )
    ).all()
    sans_reponse = sum(d.statut == StatutDevis.ENVOYE and not d.echu for d in envoyes)
    # Une demande annulée après l'accord annule le devis : le client l'avait accepté.
    acceptes = sum(
        d.statut == StatutDevis.ACCEPTE
        or (d.statut == StatutDevis.ANNULE and d.repondu_le is not None)
        for d in envoyes
    )
    decides = len(envoyes) - sans_reponse
    return Mesure(_pour_mille(acceptes, decides), decides, sans_reponse, sans_reponse > 0)


def _clients_fideles(db: Session, periode: Periode) -> Mesure:
    """Entreprises ayant une demande dans le mois, puis une autre dans les 60 jours."""
    lignes = db.execute(
        select(Demande.entreprise_id, Demande.cree_le)
        .where(
            Demande.cree_le >= periode.debut,
            Demande.cree_le < periode.fin + DELAI_DE_RETOUR,
        )
        .order_by(Demande.cree_le, Demande.id)
    ).all()
    dates: dict[uuid.UUID, list[datetime]] = {}
    for entreprise_id, cree_le in lignes:
        dates.setdefault(entreprise_id, []).append(cree_le)
    clients = [d for d in dates.values() if d[0] < periode.fin]
    revenus = [d for d in clients if len(d) > 1 and d[1] - d[0] <= DELAI_DE_RETOUR]
    encore_possible = any(
        d[0] + DELAI_DE_RETOUR > periode.instant for d in clients if d not in revenus
    )
    return Mesure(_pour_mille(len(revenus), len(clients)), len(clients), provisoire=encore_possible)


# Rapidité


def _delai_devis(db: Session, periode: Periode) -> Mesure:
    """Demandes reçues dans le mois : minutes ouvrées jusqu'au premier devis."""
    recues = db.execute(
        select(Demande.id, Demande.cree_le, Demande.statut).where(
            *periode.contient(Demande.cree_le)
        )
    ).all()
    envois = _passages_de(db, Statut.DEVIS_ENVOYE, [ligne.id for ligne in recues])
    horaires = parametres.horaires(db)
    delais = [
        horaires.duree_ouvree(ligne.cree_le, envois[ligne.id]).total_seconds() / 60
        for ligne in recues
        if ligne.id in envois
    ]
    attente = sum(
        ligne.id not in envois and ligne.statut in (Statut.NOUVELLE, Statut.EN_QUALIFICATION)
        for ligne in recues
    )
    valeur = round(median(delais), 1) if delais else None
    return Mesure(valeur, len(delais), attente, attente > 0)


def _delai_intervention(db: Session, periode: Periode) -> Mesure:
    """Dossiers acceptés (acompte compris) dans le mois : heures jusqu'au début des travaux."""
    accords = _passages_du_mois(db, Statut.ACCEPTEE, periode)
    debuts = _passages_de(db, Statut.EN_COURS, list(accords))
    delais = [
        (debut - accords[demande]).total_seconds() / 3600 for demande, debut in debuts.items()
    ]
    statuts = _statuts(db, list(accords))
    attente = sum(
        demande not in debuts and statut in (Statut.ACCEPTEE, Statut.AFFECTEE, Statut.EN_LITIGE)
        for demande, statut in statuts.items()
    )
    valeur = round(median(delais), 1) if delais else None
    return Mesure(valeur, len(delais), attente, attente > 0)


# Qualité


def _sans_retour(db: Session, periode: Periode) -> Mesure:
    """Interventions validées dans le mois. Une panne non couverte n'est pas un retour."""
    validees = db.execute(
        select(Intervention.id, Intervention.fin_garantie_le).where(
            Intervention.annulee_le.is_(None), *periode.contient(Intervention.validee_le)
        )
    ).all()
    revenues = set(
        db.scalars(
            select(RetourGarantie.intervention_id).where(
                RetourGarantie.intervention_id.in_([ligne.id for ligne in validees]),
                RetourGarantie.statut != StatutRetour.REFUSE,
            )
        )
    )
    sous_garantie = any(
        ligne.fin_garantie_le > periode.instant for ligne in validees if ligne.id not in revenues
    )
    valeur = _pour_mille(len(validees) - len(revenues), len(validees))
    return Mesure(valeur, len(validees), provisoire=sous_garantie)


def _litiges(db: Session, periode: Periode) -> Mesure:
    """Dossiers affectés pour la première fois dans le mois : un litige n'est possible qu'après."""
    affectes = list(_passages_du_mois(db, Statut.AFFECTEE, periode))
    contestes = _passages_de(db, Statut.EN_LITIGE, affectes)
    avant_validation = (Statut.ACCEPTEE, Statut.AFFECTEE, Statut.EN_COURS, Statut.PREUVES_ENVOYEES)
    exposes = any(
        statut in avant_validation and demande not in contestes
        for demande, statut in _statuts(db, affectes).items()
    )
    return Mesure(_pour_mille(len(contestes), len(affectes)), len(affectes), provisoire=exposes)


# Réseau


def _reparateurs_actifs(db: Session, periode: Periode) -> Mesure:
    """Réparateurs validés ayant commencé au moins une mission dans le mois."""
    nombre = db.scalar(
        select(func.count(Intervention.reparateur_id.distinct()))
        .join(Reparateur, Reparateur.utilisateur_id == Intervention.reparateur_id)
        .where(
            Reparateur.statut == StatutReparateur.VALIDE,
            Intervention.annulee_le.is_(None),
            *periode.contient(Intervention.debut_le),
        )
    )
    return Mesure(nombre, nombre)


# Argent


def _marge(db: Session, periode: Periode) -> Mesure:
    """Interventions validées dans le mois : marge du dossier rapportée au prix client."""
    dossiers = db.execute(
        select(Demande.id, Demande.statut)
        .join(Intervention, Intervention.demande_id == Demande.id)
        .where(Intervention.annulee_le.is_(None), *periode.contient(Intervention.validee_le))
    ).all()
    taux, montants = [], []
    for dossier in dossiers:
        compte = finances.du_dossier(db, dossier.id)
        if compte.client.du:
            taux.append(compte.marge * 1000 / compte.client.du)
            montants.append(compte.marge)
    # Tant qu'un dossier n'est pas clos, des frais ou des retenues peuvent encore changer.
    ouverts = sum(dossier.statut != Statut.CLOTUREE for dossier in dossiers)
    return Mesure(
        round(fmean(taux)) if taux else None,
        len(taux),
        ouverts,
        ouverts > 0,
        round(fmean(montants)) if montants else None,
    )


def _delai_encaissement(db: Session, periode: Periode) -> Mesure:
    """Factures émises dans le mois : jours jusqu'au paiement complet."""
    factures = db.execute(
        select(Facture.emise_le, Facture.payee_le).where(*periode.contient(Facture.emise_le))
    ).all()
    delais = [
        (facture.payee_le - facture.emise_le).total_seconds() / 86_400
        for facture in factures
        if facture.payee_le
    ]
    impayees = len(factures) - len(delais)
    valeur = round(fmean(delais), 1) if delais else None
    return Mesure(valeur, len(delais), impayees, impayees > 0)


@dataclass(frozen=True)
class Definition:
    cle: str
    famille: Famille
    libelle: str
    unite: Unite
    sens: Sens
    cible: Cle
    mesurer: Callable[[Session, Periode], Mesure]


INDICATEURS = (
    Definition(
        "demandes_recues",
        Famille.DEMANDE,
        "Demandes reçues dans le mois",
        Unite.NOMBRE,
        Sens.AU_MOINS,
        Cle.CIBLE_DEMANDES_PAR_MOIS,
        _demandes_recues,
    ),
    Definition(
        "acceptation_devis",
        Famille.DEMANDE,
        "Devis acceptés sur devis envoyés",
        Unite.POUR_MILLE,
        Sens.AU_MOINS,
        Cle.CIBLE_ACCEPTATION_TAUX,
        _acceptation,
    ),
    Definition(
        "clients_fideles",
        Famille.DEMANDE,
        "Clients qui refont une demande sous 60 jours",
        Unite.POUR_MILLE,
        Sens.AU_MOINS,
        Cle.CIBLE_CLIENTS_FIDELES_TAUX,
        _clients_fideles,
    ),
    Definition(
        "delai_devis",
        Famille.RAPIDITE,
        "Délai médian entre demande et devis, en heures ouvrées",
        Unite.MINUTES,
        Sens.MOINS_DE,
        Cle.CIBLE_DELAI_DEVIS_MINUTES,
        _delai_devis,
    ),
    Definition(
        "delai_intervention",
        Famille.RAPIDITE,
        "Délai médian entre accord et intervention",
        Unite.HEURES,
        Sens.MOINS_DE,
        Cle.CIBLE_DELAI_INTERVENTION_HEURES,
        _delai_intervention,
    ),
    Definition(
        "sans_retour_garantie",
        Famille.QUALITE,
        "Interventions validées sans retour sous garantie",
        Unite.POUR_MILLE,
        Sens.PLUS_DE,
        Cle.CIBLE_SANS_RETOUR_TAUX,
        _sans_retour,
    ),
    Definition(
        "dossiers_en_litige",
        Famille.QUALITE,
        "Dossiers passés en litige",
        Unite.POUR_MILLE,
        Sens.MOINS_DE,
        Cle.CIBLE_LITIGES_TAUX,
        _litiges,
    ),
    Definition(
        "reparateurs_actifs",
        Famille.RESEAU,
        "Réparateurs validés ayant fait au moins une mission dans le mois",
        Unite.NOMBRE,
        Sens.AU_MOINS,
        Cle.CIBLE_REPARATEURS_ACTIFS,
        _reparateurs_actifs,
    ),
    Definition(
        "marge_moyenne",
        Famille.ARGENT,
        "Marge brute moyenne par intervention",
        Unite.POUR_MILLE,
        Sens.AU_MOINS,
        Cle.CIBLE_MARGE_TAUX,
        _marge,
    ),
    Definition(
        "delai_encaissement",
        Famille.ARGENT,
        "Délai moyen d'encaissement du solde",
        Unite.JOURS,
        Sens.AU_PLUS,
        Cle.CIBLE_DELAI_ENCAISSEMENT_JOURS,
        _delai_encaissement,
    ),
)

_COMPARAISONS = {
    Sens.AU_MOINS: lambda valeur, cible: valeur >= cible,
    Sens.PLUS_DE: lambda valeur, cible: valeur > cible,
    Sens.AU_PLUS: lambda valeur, cible: valeur <= cible,
    Sens.MOINS_DE: lambda valeur, cible: valeur < cible,
}


def periode_du_mois(mois: str, instant: datetime) -> Periode:
    """`mois` s'écrit AAAA-MM."""
    annee, numero = (int(partie) for partie in mois.split("-"))
    debut = datetime(annee, numero, 1, tzinfo=UTC)
    fin = datetime(annee + numero // 12, numero % 12 + 1, 1, tzinfo=UTC)
    return Periode(debut, fin, instant)


def tableau_de_bord(db: Session, mois: str | None = None) -> TableauDeBord:
    instant = maintenant()
    mois = mois or f"{instant:%Y-%m}"
    periode = periode_du_mois(mois, instant)
    lignes = []
    for definition in INDICATEURS:
        mesure = definition.mesurer(db, periode)
        cible = parametres.lire(db, definition.cible)
        atteint = None
        if mesure.valeur is not None:
            atteint = _COMPARAISONS[definition.sens](mesure.valeur, cible)
        lignes.append(
            Indicateur(
                cle=definition.cle,
                famille=definition.famille,
                libelle=definition.libelle,
                unite=definition.unite,
                valeur=mesure.valeur,
                cible=cible,
                sens=definition.sens,
                atteint=atteint,
                base=mesure.base,
                en_attente=mesure.en_attente,
                provisoire=periode.en_cours or mesure.provisoire,
                montant_moyen=mesure.montant_moyen,
            )
        )
    return TableauDeBord(mois=mois, mois_en_cours=periode.en_cours, indicateurs=lignes)
