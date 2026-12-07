"""Requêtes simultanées, avec de vraies connexions : les limites doivent tenir."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErreurMetier
from app.modules.auth import service
from app.modules.auth.models import CodeOtp

EMAIL = "simultane@exemple.ci"
SIMULTANEES = 12


@pytest.fixture(autouse=True)
def nettoyer(engine: Engine):
    # Ces tests écrivent réellement en base, hors de la transaction annulée habituelle.
    def vider() -> None:
        with Session(engine) as db:
            db.execute(delete(CodeOtp).where(CodeOtp.email == EMAIL))
            db.commit()

    vider()
    yield
    vider()


class CourrielCompteur:
    def __init__(self) -> None:
        self.messages: list[str] = []

    def envoyer(self, destinataire: str, sujet: str, texte: str) -> None:
        self.messages.append(texte)


def en_parallele(engine: Engine, action) -> Counter:
    def executer(_: int) -> str:
        with Session(engine) as db:
            try:
                action(db)
            except ErreurMetier as erreur:
                return erreur.code
            return "ok"

    with ThreadPoolExecutor(max_workers=SIMULTANEES) as executeur:
        return Counter(executeur.map(executer, range(SIMULTANEES)))


def test_un_seul_courriel_pour_des_demandes_simultanees(engine: Engine) -> None:
    courriel = CourrielCompteur()

    resultats = en_parallele(engine, lambda db: service.demander_code(db, courriel, EMAIL))

    assert resultats == {"ok": 1, "trop_de_demandes": SIMULTANEES - 1}
    assert len(courriel.messages) == 1


def test_la_limite_par_adresse_tient_aux_demandes_simultanees(engine: Engine, monkeypatch) -> None:
    """Des e-mails différents : seul le verrou sur l'origine les départage."""
    monkeypatch.setattr(get_settings(), "otp_max_par_ip_par_heure", 3)
    adresses = [f"origine{rang:02d}@exemple.ci" for rang in range(SIMULTANEES)]

    def vider() -> None:
        with Session(engine) as db:
            db.execute(delete(CodeOtp).where(CodeOtp.email.in_(adresses)))
            db.commit()

    courriel = CourrielCompteur()
    depart = Barrier(SIMULTANEES)

    def demander(rang: int) -> str:
        with Session(engine) as db:
            db.connection()  # ouverte avant le départ, pour que les demandes se chevauchent
            depart.wait(timeout=30)
            try:
                service.demander_code(db, courriel, adresses[rang], "41.207.9.9")
            except ErreurMetier as erreur:
                return erreur.code
            return "ok"

    vider()
    try:
        with ThreadPoolExecutor(max_workers=SIMULTANEES) as executeur:
            resultats = Counter(executeur.map(demander, range(SIMULTANEES)))
    finally:
        vider()

    assert resultats == {"ok": 3, "trop_de_demandes": SIMULTANEES - 3}
    assert len(courriel.messages) == 3


def test_pas_plus_de_cinq_essais_simultanes(engine: Engine) -> None:
    courriel = CourrielCompteur()
    with Session(engine) as db:
        service.demander_code(db, courriel, EMAIL)
    # Une valeur impossible à saisir garantit que chaque essai est faux.
    resultats = en_parallele(engine, lambda db: service.verifier_code(db, EMAIL, "xxxxxx"))

    assert resultats == {"code_invalide": 5, "trop_d_essais": SIMULTANEES - 5}
    with Session(engine) as db:
        essais = db.scalar(select(func.max(CodeOtp.essais)).where(CodeOtp.email == EMAIL))
    assert essais == 5
