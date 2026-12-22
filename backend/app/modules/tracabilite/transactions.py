"""Les mouvements d'argent de la plateforme : la liste, et leur résumé par jour et par semaine."""

from datetime import date, timedelta

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session, aliased

from app.core.errors import ErreurMetier
from app.modules.comptes.models import Utilisateur
from app.modules.demandes.models import Demande
from app.modules.paiements.models import Moyen, Objet, Paiement, Sens, StatutPaiement
from app.modules.tracabilite.schemas import (
    Bougie,
    JourArgent,
    ResumeArgent,
    TotauxArgent,
    TransactionLue,
)

# Une période plus longue ferait des graphiques illisibles et des requêtes lourdes.
JOURS_MAX = 370


def lister(
    db: Session,
    limite: int,
    decalage: int,
    sens: Sens | None = None,
    objet: Objet | None = None,
    moyen: Moyen | None = None,
    depuis: date | None = None,
    jusqu_au: date | None = None,
) -> list[TransactionLue]:
    reparateur = aliased(Utilisateur)
    saisie = aliased(Utilisateur)
    annulation = aliased(Utilisateur)
    requete: Select = (
        select(Paiement, Demande.reference, reparateur.nom, saisie.nom, annulation.nom)
        .join(Demande, Demande.id == Paiement.demande_id)
        .join(saisie, saisie.id == Paiement.enregistre_par)
        .outerjoin(reparateur, reparateur.id == Paiement.reparateur_id)
        .outerjoin(annulation, annulation.id == Paiement.annule_par)
        .order_by(Paiement.cree_le.desc(), Paiement.id)
    )
    for colonne, valeur in (
        (Paiement.sens, sens),
        (Paiement.objet, objet),
        (Paiement.moyen, moyen),
    ):
        if valeur is not None:
            requete = requete.where(colonne == valeur)
    if depuis:
        requete = requete.where(_jour(Paiement.cree_le) >= depuis)
    if jusqu_au:
        requete = requete.where(_jour(Paiement.cree_le) <= jusqu_au)
    lignes = db.execute(requete.limit(limite).offset(decalage)).all()
    return [
        TransactionLue(
            id=p.id,
            cree_le=p.cree_le,
            sens=p.sens,
            objet=p.objet,
            montant=p.montant,
            frais=p.frais,
            moyen=p.moyen,
            reference_externe=p.reference_externe,
            statut=p.statut,
            demande_id=p.demande_id,
            demande_reference=ref,
            reparateur_nom=nom_reparateur,
            enregistre_par_nom=nom_saisie,
            annule_le=p.annule_le,
            annule_par_nom=nom_annulation,
            annulation_motif=p.annulation_motif,
        )
        for p, ref, nom_reparateur, nom_saisie, nom_annulation in lignes
    ]


def _jour(colonne):
    # Heure d'Abidjan = UTC : le jour se lit en UTC, quel que soit le réglage de la session.
    return func.date(func.timezone("UTC", colonne))


def resumer(db: Session, depuis: date, jusqu_au: date) -> ResumeArgent:
    if jusqu_au < depuis:
        raise ErreurMetier(422, "periode_invalide", "La fin de la période précède son début")
    if (jusqu_au - depuis).days >= JOURS_MAX:
        raise ErreurMetier(422, "periode_trop_longue", f"{JOURS_MAX} jours au plus")
    jour = _jour(Paiement.cree_le)
    confirmes = (
        select(
            jour.label("jour"),
            Paiement.sens,
            func.sum(Paiement.montant),
            func.sum(Paiement.frais),
            func.count(),
        )
        .where(Paiement.statut == StatutPaiement.CONFIRME, jour >= depuis, jour <= jusqu_au)
        .group_by(jour, Paiement.sens)
    )
    par_jour: dict[date, dict[str, int]] = {}
    frais = 0
    for le_jour, sens, montant, frais_du_jour, nombre in db.execute(confirmes):
        case_ = par_jour.setdefault(le_jour, {"entrant": 0, "sortant": 0, "nombre": 0})
        case_[sens.value] += montant
        case_["nombre"] += nombre
        frais += frais_du_jour
    annules = db.scalar(
        select(func.count()).where(
            Paiement.statut == StatutPaiement.ANNULE, jour >= depuis, jour <= jusqu_au
        )
    )
    jours = [
        JourArgent(jour=j, **par_jour.get(j, {"entrant": 0, "sortant": 0, "nombre": 0}))
        for j in _jours(depuis, jusqu_au)
    ]
    entrant = sum(j.entrant for j in jours)
    sortant = sum(j.sortant for j in jours)
    return ResumeArgent(
        depuis=depuis,
        jusqu_au=jusqu_au,
        jours=jours,
        semaines=bougies(jours),
        totaux=TotauxArgent(
            entrant=entrant,
            sortant=sortant,
            frais=frais,
            net=entrant - sortant,
            nombre=sum(j.nombre for j in jours),
            annules=annules or 0,
        ),
    )


def _jours(depuis: date, jusqu_au: date) -> list[date]:
    return [depuis + timedelta(days=n) for n in range((jusqu_au - depuis).days + 1)]


def bougies(jours: list[JourArgent]) -> list[Bougie]:
    """Une bougie par semaine (du lundi au dimanche) sur les encaissements de chaque jour."""
    semaines: dict[date, list[JourArgent]] = {}
    for j in jours:
        semaines.setdefault(j.jour - timedelta(days=j.jour.weekday()), []).append(j)
    resultat = []
    for debut, contenu in semaines.items():
        valeurs = [j.entrant for j in contenu]
        meilleur = max(contenu, key=lambda j: j.entrant)
        resultat.append(
            Bougie(
                debut=debut,
                ouverture=valeurs[0],
                cloture=valeurs[-1],
                haut=max(valeurs),
                bas=min(valeurs),
                total=sum(valeurs),
                meilleur_jour=meilleur.jour,
            )
        )
    return resultat
