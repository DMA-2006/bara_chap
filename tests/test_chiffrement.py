"""Les documents des réparateurs sont chiffrés sur le disque et lisibles par l'application."""

import base64
import shutil

import pytest
from pydantic import ValidationError

from app import cli
from app.core import stockage as stockages
from app.core.config import Settings, get_settings
from app.core.errors import ErreurMetier
from app.core.stockage import ENTETE, StockageChiffre, StockageLocal
from app.modules.comptes.models import Role
from tests.prix import photo

DOCUMENT = "reparateurs/abc/piece.jpg"
JPEG = b"\xff\xd8\xff"


def autre_cle(stockage: StockageChiffre) -> StockageChiffre:
    return StockageChiffre(stockage.dessous, b"x" * 32)


def sur_le_disque(stockage: StockageChiffre, cle: str) -> bytes:
    return (stockage.racine / cle).read_bytes()


def test_le_document_est_illisible_sur_le_disque(stockage: StockageChiffre) -> None:
    contenu = photo()
    stockage.ecrire(DOCUMENT, contenu)

    brut = sur_le_disque(stockage, DOCUMENT)
    assert brut.startswith(ENTETE)
    assert contenu[100:200] not in brut
    assert stockage.lire(DOCUMENT) == contenu


def test_deux_envois_identiques_ne_se_ressemblent_pas(stockage: StockageChiffre) -> None:
    stockage.ecrire("reparateurs/a.jpg", b"meme contenu")
    stockage.ecrire("reparateurs/b.jpg", b"meme contenu")

    a, b = (sur_le_disque(stockage, f"reparateurs/{nom}.jpg") for nom in "ab")
    assert a[len(ENTETE) :] != b[len(ENTETE) :]


def test_les_autres_fichiers_ne_changent_pas(stockage: StockageChiffre) -> None:
    stockage.ecrire("demandes/abc/photo.jpg", b"photo de panne")

    assert sur_le_disque(stockage, "demandes/abc/photo.jpg") == b"photo de panne"
    assert stockage.lire("demandes/abc/photo.jpg") == b"photo de panne"


@pytest.mark.parametrize("sabotage", ["autre_cle", "modifie", "deplace", "en_clair"])
def test_un_document_douteux_ne_se_lit_pas(stockage: StockageChiffre, sabotage: str) -> None:
    stockage.ecrire(DOCUMENT, b"piece d'identite")
    lecteur, cle = stockage, DOCUMENT
    chemin = stockage.racine / DOCUMENT
    if sabotage == "autre_cle":
        lecteur = autre_cle(stockage)
    elif sabotage == "modifie":
        brut = chemin.read_bytes()
        chemin.write_bytes(brut[:-1] + bytes([brut[-1] ^ 1]))
    elif sabotage == "deplace":
        cle = "reparateurs/un-autre/piece.jpg"
        (stockage.racine / cle).parent.mkdir(parents=True)
        shutil.copy(chemin, stockage.racine / cle)
    else:
        chemin.write_bytes(b"piece d'identite")

    with pytest.raises(ErreurMetier) as erreur:
        lecteur.lire(cle)

    assert erreur.value.code == "fichier_illisible"


def test_par_lapi_le_disque_est_chiffre_et_limage_saffiche(
    client, creer_compte, creer_reparateur_valide, stockage: StockageChiffre
) -> None:
    admin = creer_compte(Role.ADMIN)
    base = f"/api/v1/admin/reparateurs/{creer_reparateur_valide().utilisateur.id}"
    fichier = {"fichier": ("piece.jpg", photo(), "image/jpeg")}
    assert (
        client.put(f"{base}/piece-identite", files=fichier, headers=admin.headers).status_code
        == 200
    )

    [chemin] = [f for f in stockage.racine.rglob("*") if f.is_file()]
    assert chemin.read_bytes().startswith(ENTETE)
    reponse = client.get(f"{base}/piece-identite", headers=admin.headers)
    assert reponse.content.startswith(JPEG)


def test_la_commande_chiffre_les_anciens_fichiers(tmp_path, monkeypatch, capsys) -> None:
    dessous = StockageLocal(tmp_path)
    dessous.ecrire(DOCUMENT, b"recu avant le chiffrement")
    dessous.ecrire("demandes/abc/photo.jpg", b"photo de panne")
    chiffre = StockageChiffre(dessous, get_settings().octets_de_chiffrement)
    monkeypatch.setattr(cli, "get_stockage", lambda: chiffre)

    assert cli.main(["chiffrer-fichiers"]) == 0
    assert "1 fichier(s) chiffré(s)" in capsys.readouterr().out
    assert chiffre.lire(DOCUMENT) == b"recu avant le chiffrement"
    assert dessous.lire("demandes/abc/photo.jpg") == b"photo de panne"
    # Relancée : plus rien à faire, et aucun fichier provisoire oublié.
    assert chiffre.chiffrer_les_fichiers_en_clair() == 0
    assert not list(tmp_path.rglob("*.tmp"))


def test_lapplication_utilise_le_stockage_chiffre() -> None:
    assert isinstance(stockages.get_stockage(), StockageChiffre)


@pytest.mark.parametrize(
    "cle", ["", "trop-courte", base64.urlsafe_b64encode(b"x" * 16).decode(), "é" * 44]
)
def test_une_cle_invalide_bloque_le_demarrage_sans_safficher(cle: str) -> None:
    with pytest.raises(ValidationError, match="CLE_CHIFFREMENT") as erreur:
        Settings(
            _env_file=None,
            database_url="postgresql+psycopg://x@localhost/x",
            secret_key="s" * 32,
            cle_chiffrement=cle,
        )

    assert "s" * 32 not in str(erreur.value)
