import uuid
from io import BytesIO

import pytest
from PIL import Image

from app.core.config import get_settings
from app.core.fichiers import nom_de_document, preparer_photo
from app.modules.comptes.models import Role

VOCAL = b"OggS\x00\x02" + b"\x00" * 200


def photo(taille=(800, 600), format="JPEG", **options) -> bytes:
    sortie = BytesIO()
    Image.new("RGB", taille, "red").save(sortie, format, **options)
    return sortie.getvalue()


def photo_avec_gps() -> bytes:
    exif = Image.Exif()
    exif[0x010F] = "FabricantDuTelephone"
    exif[0x8825] = {1: "N", 2: (5.0, 21.0, 36.0), 3: "W", 4: (4.0, 0.0, 30.0)}
    return photo(exif=exif, comment=b"chez le client")


def fichiers_stockes(stockage) -> list:
    return [f for f in stockage.racine.rglob("*") if f.is_file()]


class Dossier:
    def __init__(self, client, creer_compte, creer_reparateur_valide, creer_demande) -> None:
        self.http = client
        self.cliente = creer_compte(Role.CLIENT)
        self.operateur = creer_compte(Role.OPERATEUR)
        self.premier = creer_reparateur_valide()
        self.second = creer_reparateur_valide()
        self.id = creer_demande(self.cliente)["id"]
        self.base = f"/api/v1/demandes/{self.id}"

    def ajouter(self, compte, contenu: bytes, cle: str | None = None):
        return self.http.post(
            f"{self.base}/pieces-jointes",
            data={"cle_envoi": cle or str(uuid.uuid4())},
            files={"fichier": ("photo.jpg", contenu, "image/jpeg")},
            headers=compte.headers,
        )

    def dans_le_fil(self, compte, contenu: bytes, cle: str | None = None, **champs):
        return self.http.post(
            f"{self.base}/messages/fichier",
            data={"cle_envoi": cle or str(uuid.uuid4()), **champs},
            files={"fichier": ("envoi", contenu)},
            headers=compte.headers,
        )

    def telecharger(self, compte, piece_id: str):
        return self.http.get(f"/api/v1/pieces-jointes/{piece_id}/contenu", headers=compte.headers)


@pytest.fixture
def dossier(client, creer_compte, creer_reparateur_valide, creer_demande) -> Dossier:
    return Dossier(client, creer_compte, creer_reparateur_valide, creer_demande)


def test_la_photo_perd_sa_position_gps(dossier: Dossier) -> None:
    originale = photo_avec_gps()
    assert Image.open(BytesIO(originale)).getexif().get_ifd(0x8825)

    piece = dossier.ajouter(dossier.cliente, originale).json()
    recue = dossier.telecharger(dossier.operateur, piece["id"]).content

    image = Image.open(BytesIO(recue))
    assert not dict(image.getexif())
    assert "comment" not in image.info
    assert b"FabricantDuTelephone" not in recue and b"chez le client" not in recue


def test_grande_photo_reduite_sous_300_ko() -> None:
    bruit = Image.effect_noise((3000, 2200), 100).convert("RGB")
    sortie = BytesIO()
    bruit.save(sortie, "PNG")

    prete = preparer_photo(sortie.getvalue())

    assert len(prete.contenu) <= 300 * 1024
    assert max(Image.open(BytesIO(prete.contenu)).size) <= 1600
    assert prete.type_mime == "image/jpeg"


def test_photo_remise_a_lendroit() -> None:
    exif = Image.Exif()
    exif[0x0112] = 6  # prise avec le téléphone tourné d'un quart de tour

    prete = preparer_photo(photo((400, 200), exif=exif))

    assert Image.open(BytesIO(prete.contenu)).size == (200, 400)


@pytest.mark.parametrize("format", ["PNG", "WEBP"])
def test_autres_formats_convertis(dossier: Dossier, format) -> None:
    reponse = dossier.ajouter(dossier.cliente, photo(format=format))

    assert reponse.status_code == 201
    assert reponse.json()["type_mime"] == "image/jpeg"


def test_note_vocale(dossier: Dossier) -> None:
    reponse = dossier.ajouter(dossier.cliente, VOCAL)

    assert reponse.json()["type"] == "vocal"
    recu = dossier.telecharger(dossier.cliente, reponse.json()["id"])
    assert recu.content == VOCAL
    assert recu.headers["content-type"] == "audio/ogg"
    assert recu.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize(
    "contenu",
    [
        b"<html><script>alert(1)</script></html>",
        b"%PDF-1.7 document",
        b"\x00\x00\x00\x18ftypheic" + b"\x00" * 50,
        b"\xff\xd8\xff" + b"image abimee",
        b"",
    ],
    ids=["html", "pdf", "heic", "jpeg abime", "vide"],
)
def test_fichiers_refuses(dossier: Dossier, stockage, contenu) -> None:
    assert dossier.ajouter(dossier.cliente, contenu).status_code == 415
    assert fichiers_stockes(stockage) == []


def test_image_aux_dimensions_demesurees(dossier: Dossier, monkeypatch) -> None:
    monkeypatch.setattr("app.core.fichiers.PIXELS_MAX", 1000)

    assert dossier.ajouter(dossier.cliente, photo()).status_code == 413


def test_vocal_trop_long(dossier: Dossier) -> None:
    contenu = b"OggS" + b"\x00" * get_settings().taille_max_vocal

    assert dossier.ajouter(dossier.cliente, contenu).status_code == 413


@pytest.mark.parametrize("taille_annoncee", [True, False], ids=["annoncee", "cachee"])
def test_requete_trop_grosse(client, taille_annoncee) -> None:
    enorme = b"x" * (get_settings().taille_max_requete + 1)
    # Un générateur est envoyé sans en-tête Content-Length.
    contenu = enorme if taille_annoncee else iter([enorme])

    reponse = client.post(
        "/api/v1/auth/code", content=contenu, headers={"Content-Type": "application/json"}
    )

    assert reponse.status_code == 413


def test_envoi_repete_sans_doublon(dossier: Dossier, stockage) -> None:
    cle = str(uuid.uuid4())

    premier = dossier.ajouter(dossier.cliente, photo(), cle)
    second = dossier.ajouter(dossier.cliente, photo(), cle)

    assert (premier.status_code, second.status_code) == (201, 200)
    assert premier.json()["id"] == second.json()["id"]
    assert len(fichiers_stockes(stockage)) == 1


def test_message_avec_fichier_repete(dossier: Dossier, stockage) -> None:
    cle = str(uuid.uuid4())

    premier = dossier.dans_le_fil(dossier.cliente, VOCAL, cle)
    second = dossier.dans_le_fil(dossier.cliente, VOCAL, cle)

    assert (premier.status_code, second.status_code) == (201, 200)
    assert premier.json()["type"] == "vocal"
    assert second.json() == premier.json()
    assert len(fichiers_stockes(stockage)) == 1


def test_nombre_de_fichiers_limite(dossier: Dossier) -> None:
    for _ in range(get_settings().max_fichiers_par_demande):
        assert dossier.ajouter(dossier.cliente, VOCAL).status_code == 201

    assert dossier.ajouter(dossier.cliente, VOCAL).json()["code"] == "trop_de_fichiers"


def test_plus_de_fichiers_apres_annulation(dossier: Dossier) -> None:
    cle = str(uuid.uuid4())
    dossier.ajouter(dossier.cliente, VOCAL, cle)
    dossier.http.post(f"{dossier.base}/annuler", headers=dossier.cliente.headers)

    # Le renvoi d'un fichier déjà reçu reste accepté, pas un nouveau.
    assert dossier.ajouter(dossier.cliente, VOCAL, cle).status_code == 200
    assert dossier.ajouter(dossier.cliente, VOCAL).status_code == 409


def test_fichiers_de_la_demande_selon_qui_demande(dossier: Dossier, creer_compte) -> None:
    d = dossier
    piece = d.ajouter(d.cliente, photo()).json()["id"]
    intrus = creer_compte(Role.CLIENT)

    assert d.telecharger(d.cliente, piece).status_code == 200
    assert d.telecharger(d.operateur, piece).status_code == 200
    assert d.telecharger(intrus, piece).status_code == 404
    # La transmission aux réparateurs consultés viendra au lot 3.
    assert d.telecharger(d.premier, piece).status_code == 404
    liste = f"{d.base}/pieces-jointes"
    assert d.http.get(liste, headers=intrus.headers).status_code == 404
    assert d.ajouter(intrus, VOCAL).status_code == 404


def test_le_fichier_dun_fil_reparateur_reste_dans_ce_fil(dossier: Dossier) -> None:
    d = dossier
    cible = {"canal": "reparateur", "reparateur_id": str(d.premier.utilisateur.id)}
    piece = d.dans_le_fil(d.operateur, photo(), **cible).json()["piece_jointe"]["id"]

    assert d.telecharger(d.premier, piece).status_code == 200
    assert d.telecharger(d.operateur, piece).status_code == 200
    assert d.telecharger(d.second, piece).status_code == 404
    assert d.telecharger(d.cliente, piece).status_code == 404
    liste = d.http.get(f"{d.base}/pieces-jointes", headers=d.cliente.headers).json()
    assert liste == []


def test_le_fichier_du_fil_client_est_cache_aux_reparateurs(dossier: Dossier) -> None:
    d = dossier
    d.dans_le_fil(
        d.operateur,
        VOCAL,
        canal="reparateur",
        reparateur_id=str(d.premier.utilisateur.id),
    )
    piece = d.dans_le_fil(d.cliente, VOCAL).json()["piece_jointe"]["id"]

    assert d.telecharger(d.cliente, piece).status_code == 200
    assert d.telecharger(d.premier, piece).status_code == 404


def test_documents_du_reparateur(dossier: Dossier, creer_compte, stockage) -> None:
    d = dossier
    admin = creer_compte(Role.ADMIN)
    base = f"/api/v1/admin/reparateurs/{d.premier.utilisateur.id}"
    envoi = {"fichier": ("p.jpg", photo_avec_gps(), "image/jpeg")}

    for nom in ("photo", "piece-identite"):
        reponse = d.http.put(f"{base}/{nom}", files=envoi, headers=admin.headers)
        assert reponse.status_code == 200, reponse.text
    assert reponse.json()["a_une_photo"] and reponse.json()["a_une_piece_identite"]

    url_photo = f"/api/v1/reparateurs/{d.premier.utilisateur.id}/photo"
    assert d.http.get(url_photo, headers=d.operateur.headers).status_code == 200
    identite = f"{base}/piece-identite"
    assert d.http.get(identite, headers=d.operateur.headers).status_code == 403
    assert d.http.get(identite, headers=admin.headers).status_code == 200

    # Remplacer la photo efface l'ancienne.
    d.http.put(f"{base}/photo", files=envoi, headers=admin.headers)
    assert len(fichiers_stockes(stockage)) == 2


def test_un_reparateur_naccepte_pas_une_note_vocale_comme_photo(
    dossier: Dossier, creer_compte
) -> None:
    admin = creer_compte(Role.ADMIN)
    url = f"/api/v1/admin/reparateurs/{dossier.premier.utilisateur.id}/photo"

    reponse = dossier.http.put(url, files={"fichier": ("v.ogg", VOCAL)}, headers=admin.headers)

    assert reponse.status_code == 415


@pytest.mark.parametrize("cle", ["../secret", "a/../../secret", "/etc/passwd"])
def test_le_stockage_reste_dans_son_dossier(stockage, cle) -> None:
    with pytest.raises(ValueError):
        stockage.lire(cle)


PDF = b"%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n"


def envoyer_document(dossier: Dossier, compte, contenu: bytes, nom: str = "devis.pdf"):
    return dossier.http.post(
        f"{dossier.base}/messages/fichier",
        data={"cle_envoi": str(uuid.uuid4())},
        files={"fichier": (nom, contenu, "application/pdf")},
        headers=compte.headers,
    )


def test_un_document_pdf_part_dans_le_fil_avec_son_nom(dossier: Dossier) -> None:
    reponse = envoyer_document(dossier, dossier.cliente, PDF, "../../Devis Plomberie été.pdf")

    assert reponse.status_code == 201
    message = reponse.json()
    assert message["type"] == "document"
    assert message["piece_jointe"]["nom"] == "Devis Plomberie été.pdf"
    assert message["piece_jointe"]["type_mime"] == "application/pdf"

    recu = dossier.telecharger(dossier.operateur, message["piece_jointe"]["id"])
    assert recu.content == PDF
    assert recu.headers["content-type"] == "application/pdf"
    assert recu.headers["x-content-type-options"] == "nosniff"
    disposition = recu.headers["content-disposition"]
    assert disposition.startswith('attachment; filename="fichier.pdf"')
    assert "filename*=UTF-8''Devis%20Plomberie%20%C3%A9t%C3%A9.pdf" in disposition


def test_un_document_trop_gros_est_refuse(dossier: Dossier, stockage, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "taille_max_document", len(PDF) - 1)

    assert envoyer_document(dossier, dossier.cliente, PDF).status_code == 413
    assert fichiers_stockes(stockage) == []


def test_un_document_nest_pas_une_photo_de_la_demande(dossier: Dossier) -> None:
    reponse = dossier.ajouter(dossier.cliente, PDF)

    assert reponse.status_code == 415
    assert "PDF" not in reponse.json()["detail"]


def test_le_fil_dit_quil_accepte_les_pdf(dossier: Dossier) -> None:
    reponse = dossier.dans_le_fil(dossier.cliente, b"<html></html>")

    assert reponse.status_code == 415
    assert "document PDF" in reponse.json()["detail"]


def test_une_photo_du_fil_reste_nette(dossier: Dossier) -> None:
    grande = BytesIO()
    Image.effect_noise((3000, 2200), 30).convert("RGB").save(grande, "JPEG", quality=90)

    message = dossier.dans_le_fil(dossier.cliente, grande.getvalue()).json()
    recue = dossier.telecharger(dossier.cliente, message["piece_jointe"]["id"]).content

    image = Image.open(BytesIO(recue))
    assert max(image.size) > 1600
    assert max(image.size) <= get_settings().photo_message_dimension_max
    assert len(recue) <= get_settings().photo_message_octets_max
    assert message["piece_jointe"]["nom"] is None


@pytest.mark.parametrize(
    ("recu", "attendu"),
    [
        ("devis.pdf", "devis.pdf"),
        ("Facture.PDF", "Facture.pdf"),
        ("C:\\Users\\awa\\plan maison", "plan maison.pdf"),
        ("  \u202edoc\n.pdf  ", "doc.pdf"),
        ("", "document.pdf"),
        (None, "document.pdf"),
        ("a" * 300 + ".pdf", "a" * 96 + ".pdf"),
    ],
)
def test_nom_de_document(recu, attendu) -> None:
    assert nom_de_document(recu) == attendu
