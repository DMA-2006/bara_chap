"""Toute transition interdite est refusée : le critère de fin du lot 2."""

import itertools
import re
import uuid

import pytest
from sqlalchemy import delete, select, text, update
from sqlalchemy.exc import DBAPIError

from app.core.config import BASE_DIR
from app.core.errors import ErreurMetier
from app.modules.comptes.models import Role
from app.modules.demandes import etats
from app.modules.demandes.etats import Acteur
from app.modules.demandes.models import Demande, JournalStatut, Statut

NOMS_ACTEURS = {
    "Client": {Acteur.CLIENT},
    "Réparateur": {Acteur.REPARATEUR},
    "Opérateur": {Acteur.OPERATEUR, Acteur.ADMIN},
    "Administrateur": {Acteur.ADMIN},
    "Système": {Acteur.SYSTEME},
}


def transitions_du_document() -> dict[tuple[Statut, Statut], frozenset[Acteur]]:
    """Lit les lignes de transitions (T02 et suivantes) de docs/transitions-statut.md."""
    document = (BASE_DIR / "docs" / "transitions-statut.md").read_text(encoding="utf-8")
    attendues = {}
    for ligne in document.splitlines():
        cellules = [c.strip() for c in ligne.strip("|").split("|")]
        if not re.fullmatch(r"T\d\d", cellules[0]) or cellules[0] == "T01":
            continue
        _, departs, arrivee, qui = cellules[:4]
        acteurs = frozenset().union(*(a for nom, a in NOMS_ACTEURS.items() if nom in qui))
        for depart in re.findall(r"`(\w+)`", departs):
            attendues[Statut(depart), Statut(arrivee.strip("`"))] = acteurs
    return attendues


def test_le_code_suit_le_document() -> None:
    du_code = {cle: regle.acteurs for cle, regle in etats.TRANSITIONS.items()}

    assert du_code == transitions_du_document()


@pytest.mark.parametrize(("ancien", "nouveau"), list(itertools.product(Statut, Statut)))
def test_chaque_couple_de_statuts(ancien: Statut, nouveau: Statut) -> None:
    autorises = transitions_du_document().get((ancien, nouveau), frozenset())

    for acteur in Acteur:
        if acteur in autorises:
            etats.verifier_transition(ancien, nouveau, acteur, "motif")
        else:
            with pytest.raises(ErreurMetier) as refus:
                etats.verifier_transition(ancien, nouveau, acteur, "motif")
            assert refus.value.statut == (403 if autorises else 409)


def test_une_demande_annulee_ne_repart_pas() -> None:
    assert not [cle for cle in etats.TRANSITIONS if cle[0] == Statut.ANNULEE]


def test_une_demande_cloturee_ne_se_rouvre_que_pour_corriger_un_paiement() -> None:
    sorties = {cle: regle for cle, regle in etats.TRANSITIONS.items() if cle[0] == Statut.CLOTUREE}

    assert list(sorties) == [(Statut.CLOTUREE, Statut.FACTUREE)]
    [regle] = sorties.values()
    assert (regle.acteurs, regle.motif_obligatoire) == ({Acteur.ADMIN}, True)


@pytest.mark.parametrize("motif", [None, "", "   "])
def test_motif_obligatoire_pour_un_litige(motif) -> None:
    with pytest.raises(ErreurMetier) as refus:
        etats.verifier_transition(Statut.EN_COURS, Statut.EN_LITIGE, Acteur.CLIENT, motif)

    assert refus.value.code == "motif_obligatoire"


@pytest.fixture
def demande(creer_compte, creer_demande) -> dict:
    return creer_demande(creer_compte(Role.CLIENT))


def lignes_journal(db) -> list[JournalStatut]:
    return list(db.scalars(select(JournalStatut).order_by(JournalStatut.id)))


def test_chaque_changement_est_journalise(db_session, demande) -> None:
    etats.changer_statut(
        db_session, uuid.UUID(demande["id"]), Statut.ANNULEE, Acteur.ADMIN, None, "doublon"
    )
    db_session.commit()

    lignes = lignes_journal(db_session)

    assert [(ligne.ancien_statut, ligne.nouveau_statut, ligne.motif) for ligne in lignes] == [
        (None, Statut.NOUVELLE, None),
        (Statut.NOUVELLE, Statut.ANNULEE, "doublon"),
    ]


def test_un_refus_ne_change_rien(db_session, demande) -> None:
    identifiant = uuid.UUID(demande["id"])

    with pytest.raises(ErreurMetier):
        etats.changer_statut(db_session, identifiant, Statut.CLOTUREE, Acteur.ADMIN, None)

    assert db_session.get(Demande, identifiant).statut == Statut.NOUVELLE
    assert len(lignes_journal(db_session)) == 1


@pytest.mark.parametrize(
    "operation",
    [
        update(JournalStatut).values(motif="réécrit"),
        delete(JournalStatut),
        text("TRUNCATE journal_statut"),
    ],
    ids=["modification", "suppression", "vidage"],
)
def test_la_base_protege_le_journal(db_session, demande, operation) -> None:
    with pytest.raises(DBAPIError, match="ni modifié ni supprimé"):
        db_session.execute(operation)
