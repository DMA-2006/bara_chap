"""Contrôle des fichiers reçus. Le nom et le type annoncés par l'envoyeur sont ignorés."""

import re
import unicodedata
from dataclasses import dataclass
from io import BytesIO
from typing import Literal
from urllib.parse import quote

from fastapi import Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import get_settings
from app.core.errors import ErreurMetier

PIXELS_MAX = 40_000_000
# Les seuls types servis : ceux que preparer_envoi produit.
EXTENSIONS = {
    "image/jpeg": "jpg",
    "audio/ogg": "ogg",
    "audio/webm": "webm",
    "audio/amr": "amr",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
    "audio/mp4": "m4a",
    "application/pdf": "pdf",
}
_QUALITES = (85, 75, 65, 55, 45)


@dataclass(frozen=True)
class FichierPret:
    type: Literal["photo", "vocal", "document"]
    type_mime: str
    extension: str
    contenu: bytes


def _format_non_accepte(documents: bool = False) -> ErreurMetier:
    formats = "photo JPEG, PNG ou WebP, note vocale"
    if documents:
        formats += ", document PDF"
    return ErreurMetier(415, "format_non_accepte", f"Formats acceptés : {formats}")


def _trop_gros() -> ErreurMetier:
    return ErreurMetier(413, "fichier_trop_gros", "Fichier trop volumineux")


def _est_une_image(debut: bytes) -> bool:
    return (
        debut.startswith(b"\xff\xd8\xff")
        or debut.startswith(b"\x89PNG\r\n\x1a\n")
        or (debut[:4] == b"RIFF" and debut[8:12] == b"WEBP")
    )


def _format_audio(debut: bytes) -> tuple[str, str] | None:
    """Renvoie (type MIME, extension) pour les formats des enregistreurs de téléphone."""
    if debut.startswith(b"OggS"):
        return "audio/ogg", "ogg"
    if debut.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm", "webm"
    if debut.startswith(b"#!AMR"):
        return "audio/amr", "amr"
    if debut.startswith(b"ID3") or debut[:2] in (b"\xff\xfb", b"\xff\xf3"):
        return "audio/mpeg", "mp3"
    if debut[:4] == b"RIFF" and debut[8:12] == b"WAVE":
        return "audio/wav", "wav"
    # Conteneur MP4 : on liste les marques admises, les photos HEIC utilisent le même.
    if debut[4:8] == b"ftyp" and debut[8:12] in (
        b"M4A ",
        b"mp41",
        b"mp42",
        b"isom",
        b"iso2",
        b"iso5",
        b"iso6",
        b"3gp4",
        b"3gp5",
        b"dash",
    ):
        return "audio/mp4", "m4a"
    return None


def preparer_photo(
    contenu: bytes, dimension_max: int = 1600, octets_max: int = 300 * 1024
) -> FichierPret:
    """Réécrit la photo : JPEG léger, bien orienté, sans aucune métadonnée (dont le GPS)."""
    try:
        with Image.open(BytesIO(contenu), formats=["JPEG", "PNG", "WEBP"]) as source:
            # Vérifié avant de décompresser : une petite image peut cacher des milliards de pixels.
            if source.width * source.height > PIXELS_MAX:
                raise _trop_gros()
            droite = ImageOps.exif_transpose(source).convert("RGBA")
    except Image.DecompressionBombError as erreur:
        raise _trop_gros() from erreur
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as erreur:
        raise _format_non_accepte() from erreur

    # Une image neuve sur fond blanc : rien de l'originale n'est recopié hormis les pixels.
    propre = Image.new("RGB", droite.size, "white")
    propre.paste(droite, mask=droite.getchannel("A"))

    dimension = dimension_max
    while True:
        reduite = propre.copy()
        reduite.thumbnail((dimension, dimension))
        for qualite in _QUALITES:
            sortie = BytesIO()
            reduite.save(sortie, "JPEG", quality=qualite, optimize=True)
            if sortie.tell() <= octets_max:
                return FichierPret("photo", "image/jpeg", "jpg", sortie.getvalue())
        dimension = int(dimension * 0.8)


def lire_envoi(envoi: UploadFile, maximum: int) -> bytes:
    contenu = envoi.file.read(maximum + 1)
    if len(contenu) > maximum:
        raise _trop_gros()
    if not contenu:
        raise _format_non_accepte()
    return contenu


def preparer_envoi(envoi: UploadFile, *, messagerie: bool = False) -> FichierPret:
    """Accepte une photo ou une note vocale ; dans un fil de messages (`messagerie`), aussi un
    document PDF, et les photos y gardent une meilleure définition."""
    reglages = get_settings()
    maximum = reglages.taille_max_photo_recue
    if messagerie:
        maximum = max(maximum, reglages.taille_max_document)
    contenu = lire_envoi(envoi, maximum)
    if _est_une_image(contenu[:12]):
        if len(contenu) > reglages.taille_max_photo_recue:
            raise _trop_gros()
        if not messagerie:
            return preparer_photo(contenu)
        return preparer_photo(
            contenu,
            dimension_max=reglages.photo_message_dimension_max,
            octets_max=reglages.photo_message_octets_max,
        )
    if messagerie and contenu.startswith(b"%PDF-"):
        if len(contenu) > reglages.taille_max_document:
            raise _trop_gros()
        return FichierPret("document", "application/pdf", "pdf", contenu)
    audio = _format_audio(contenu[:12])
    if audio is None:
        raise _format_non_accepte(messagerie)
    if len(contenu) > reglages.taille_max_vocal:
        raise _trop_gros()
    return FichierPret("vocal", audio[0], audio[1], contenu)


def nom_de_document(nom: str | None) -> str:
    """Le nom d'un document reçu, sans chemin ni caractère de contrôle, terminé par .pdf."""
    base = (nom or "").replace("\\", "/").rsplit("/", 1)[-1]
    base = unicodedata.normalize("NFC", base)
    base = "".join(c for c in base if unicodedata.category(c)[0] != "C")
    base = re.sub(r"\s+", " ", base).strip(" .")
    if base.lower().endswith(".pdf"):
        base = base[:-4].rstrip(" .")
    return f"{base[:96] or 'document'}.pdf"


def reponse_fichier(contenu: bytes, type_mime: str, cache: str, nom: str | None = None) -> Response:
    """Sert un fichier reçu sans qu'un navigateur puisse l'interpréter autrement.

    Les photos, réécrites par preparer_photo, s'affichent. Les notes vocales, gardées telles
    qu'envoyées, se téléchargent au lieu de s'ouvrir. L'application les lit par fetch() avec
    le jeton : l'en-tête ne la gêne pas.
    """
    extension = EXTENSIONS.get(type_mime)
    if extension is None:
        type_mime, extension = "application/octet-stream", "bin"
    disposition = "inline" if type_mime == "image/jpeg" else "attachment"
    entete = f'{disposition}; filename="fichier.{extension}"'
    if nom:
        # Le vrai nom (accents compris) pour les navigateurs qui savent le lire.
        entete += f"; filename*=UTF-8''{quote(nom, safe='')}"
    return Response(
        contenu,
        media_type=type_mime,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": cache,
            "Content-Disposition": entete,
        },
    )
