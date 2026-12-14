"""Mise en page HTML des e-mails : le texte brut reste la version de référence.

Le message part en deux versions (texte et HTML) ; le client de messagerie choisit. Règles :
- aucune ressource externe : le logo et les icônes voyagent dans le message (Content-ID),
  rien ne se télécharge à l'ouverture, rien ne signale que le message a été lu. Les icônes
  sont des PNG, car Gmail n'affiche pas le SVG ;
- aucun lien : un code de connexion n'a pas à en contenir, et un lien dans un e-mail
  de sécurité est ce que les hameçonneurs imitent ;
- tout le texte est échappé, car il peut contenir des données saisies par des utilisateurs ;
- mise en page par tableaux et styles dans les balises : seule façon fiable de s'afficher
  partout (Gmail, Outlook, téléphones).

L'allure : rouge et crème du logo, un auvent de boutique en tête (l'étal du quartier), le
code en tuiles, les trois temps d'un dépannage en bas. Le fond est blanc, et le logo,
transparent, se pose directement dessus.

Un paragraphe réduit à un nombre de 4 à 8 chiffres est un code.
Le bloc « Besoin d'aide ? » n'apparaît que si un contact est configuré (CONTACT_AIDE) : on
n'affiche jamais un numéro inventé.
"""

import re
from html import escape
from pathlib import Path

# Content-ID -> contenu : « logo.png » est désigné par « cid:logo@barachap » dans le HTML.
IMAGES = {
    f"{fichier.stem}@barachap": fichier.read_bytes()
    for fichier in sorted((Path(__file__).parent / "ressources").glob("*.png"))
}

ROUGE = "#dc1616"
ROUGE_FONCE = "#a80f0f"
CREME = "#fdf6e2"
CREME_FONCE = "#efe2bd"
TEXTE = "#3d2b27"
TEXTE_DISCRET = "#7a5f57"
# Un fond peint par une image n'est pas inversé par le mode sombre des messageries (Gmail sur
# téléphone, Outlook) : le blanc reste blanc, et le logo reste lisible.
BLANC = "background-color:#ffffff;background-image:linear-gradient(#ffffff,#ffffff);"
POLICE = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
POLICE_CODE = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"

# Les trois temps d'un dépannage. Chaque promesse doit exister dans les règles métier.
ETAPES = (
    ("devis", "Devis clair"),
    ("artisan", "Artisan sur place"),
    ("garantie", "Garantie 30 jours"),
)

_PREFIXE_SUJET = "BARA'CHAP : "
_CODE = re.compile(r"\d{4,8}")
_FESTONS = 10

_STYLE_PARAGRAPHE = (
    f"margin:0 0 14px;font-family:{POLICE};font-size:15px;line-height:1.65;color:{TEXTE};"
    "text-align:center;"
)
_STYLE_TUILE = (
    f"display:inline-block;width:38px;margin:0 2px;padding:11px 0 12px;background:{ROUGE};"
    f"border-bottom:4px solid {ROUGE_FONCE};border-radius:8px;text-align:center;"
    f"font-family:{POLICE_CODE};font-size:28px;line-height:32px;font-weight:700;color:#ffffff;"
)
_TABLE = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"'


def titre_depuis(sujet: str) -> str:
    """« BARA'CHAP : votre code de connexion » devient « Votre code de connexion »."""
    titre = sujet.removeprefix(_PREFIXE_SUJET).strip()
    return titre[:1].upper() + titre[1:]


def images_jointes(html: str) -> dict[str, bytes]:
    """Seulement les images que ce message affiche : le reste l'alourdirait pour rien."""
    return {cid: contenu for cid, contenu in IMAGES.items() if f"cid:{cid}" in html}


def _icone(nom: str, taille: int, style: str = "") -> str:
    # alt vide : l'icône décore, le texte à côté dit déjà tout.
    return (
        f'<img src="cid:icone-{nom}@barachap" width="{taille}" height="{taille}" alt="" '
        f'style="width:{taille}px;height:{taille}px;border:0;{style}">'
    )


def _auvent() -> str:
    """Bâche rayée à festons, comme au-dessus d'un étal."""
    # Crème et non blanc : sur la carte blanche, une bande blanche disparaîtrait.
    rayures = [ROUGE if rang % 2 == 0 else CREME_FONCE for rang in range(_FESTONS + 1)]
    hautes = "".join(
        f'<td height="30" style="height:30px;line-height:30px;font-size:0;background:{couleur};">'
        "&nbsp;</td>"
        for couleur in rayures
    )
    festons = "".join(
        f'<td height="16" style="height:16px;line-height:16px;font-size:0;background:{couleur};'
        'border-radius:0 0 24px 24px;">&nbsp;</td>'
        for couleur in rayures
    )
    return (
        f'<tr><td height="10" style="height:10px;line-height:10px;font-size:0;'
        f'background:{ROUGE_FONCE};border-radius:18px 18px 0 0;">&nbsp;</td></tr>'
        f'<tr><td style="padding:0;">{_TABLE} style="table-layout:fixed;">'
        f"<tr>{hautes}</tr><tr>{festons}</tr></table></td></tr>"
    )


def _ticket(code: str) -> str:
    """Une tuile par chiffre. Aucune espace entre elles : le copier-coller rend le code entier."""
    tuiles = "".join(f'<span style="{_STYLE_TUILE}">{escape(chiffre)}</span>' for chiffre in code)
    return (
        f'{_TABLE} style="margin:6px 0 20px;"><tr>'
        f'<td align="center" style="background:{CREME};border:2px dashed {ROUGE};'
        'border-radius:14px;padding:14px 4px 18px;">'
        f'<div style="margin-bottom:10px;font-family:{POLICE};font-size:11px;font-weight:700;'
        f'letter-spacing:3px;color:{ROUGE};text-transform:uppercase;">Votre code</div>'
        f'<div style="white-space:nowrap;">{tuiles}</div>'
        "</td></tr></table>"
    )


def _bloc(paragraphe: str) -> str:
    if _CODE.fullmatch(paragraphe):
        return _ticket(paragraphe)
    lignes = "<br>".join(escape(ligne) for ligne in paragraphe.split("\n"))
    return f'<p style="{_STYLE_PARAGRAPHE}">{lignes}</p>'


def _etiquette(avec_code: bool) -> str:
    nom, texte = ("cadenas", "Connexion sécurisée") if avec_code else ("cloche", "À lire")
    return (
        f'<span style="display:inline-block;background:{ROUGE};color:{CREME};'
        f"border-radius:30px;padding:7px 18px;font-family:{POLICE};font-size:11px;"
        'line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;">'
        f"{_icone(nom, 14, 'vertical-align:-3px;margin-right:8px;')}{texte}</span>"
    )


def _aide(contact: str) -> str:
    if not contact.strip():
        return ""
    return (
        '<tr><td style="padding:0 24px 22px;">'
        f"{_TABLE}><tr>"
        f'<td width="64" align="center" style="background:{ROUGE};border-radius:14px 0 0 14px;">'
        f"{_icone('aide', 32)}</td>"
        f'<td style="background:#ffffff;border:2px solid {ROUGE};border-left:0;'
        f"border-radius:0 14px 14px 0;padding:14px 16px;font-family:{POLICE};font-size:14px;"
        f'line-height:1.5;color:{TEXTE};">'
        f'<strong style="display:block;font-size:16px;color:{ROUGE};">'
        f"Besoin d'aide ?</strong>{escape(contact.strip())}"
        "</td></tr></table></td></tr>"
    )


def _etapes() -> str:
    cases = "".join(
        f'<td width="33%" align="center" valign="top" style="padding:0 4px;font-family:{POLICE};">'
        f"{_icone(nom, 48)}"
        f'<div style="margin-top:6px;font-size:12px;font-weight:700;color:{TEXTE};">{libelle}</div>'
        "</td>"
        for nom, libelle in ETAPES
    )
    return (
        f'<tr><td style="padding:18px 20px 22px;border-top:2px dashed {CREME_FONCE};">'
        f"{_TABLE}><tr>{cases}</tr></table></td></tr>"
    )


def en_html(sujet: str, texte: str, contact_aide: str = "") -> str:
    paragraphes = [p.strip() for p in re.split(r"\n\s*\n", texte.strip()) if p.strip()]
    corps = "\n".join(_bloc(p) for p in paragraphes)
    avec_code = any(_CODE.fullmatch(p) for p in paragraphes)
    titre = escape(titre_depuis(sujet))
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<style>:root{{color-scheme:light only;supported-color-schemes:light only;}}</style>
<title>{titre}</title>
</head>
<body style="margin:0;padding:0;{BLANC}">
{_TABLE} style="{BLANC}">
<tr><td align="center" style="padding:28px 10px;">
{_TABLE} style="max-width:520px;{BLANC}border:1px solid {CREME_FONCE};\
border-radius:18px;">
{_auvent()}
<tr><td align="center" style="padding:18px 24px 6px;">
<img src="cid:logo@barachap" width="230" alt="Bara'Chap, réparation &amp; services" \
style="display:block;width:230px;max-width:100%;height:auto;border:0;font-family:{POLICE};\
font-size:22px;font-weight:700;color:{ROUGE};">
</td></tr>
<tr><td align="center" style="padding:12px 24px 0;">{_etiquette(avec_code)}</td></tr>
<tr><td style="padding:14px 24px 22px;">
<h1 style="margin:0 0 16px;font-family:{POLICE};font-size:26px;line-height:1.25;\
font-weight:800;text-align:center;color:{TEXTE};">{titre}</h1>
{_TABLE}><tr><td style="{BLANC}border:1px solid {CREME_FONCE};\
border-bottom:5px solid {CREME_FONCE};border-radius:16px;padding:22px 16px 8px;">
{corps}
</td></tr></table>
</td></tr>
{_aide(contact_aide)}
{_etapes()}
<tr><td align="center" style="background:{ROUGE};border-radius:0 0 18px 18px;\
padding:20px 24px;font-family:{POLICE};font-size:12px;line-height:1.7;color:{CREME};">
<div style="font-family:Georgia, 'Times New Roman', serif;font-style:italic;font-size:24px;\
font-weight:700;color:#ffffff;">Bara'Chap</div>
<div style="font-weight:700;">Réparation &amp; services · Abidjan, Côte d'Ivoire</div>
<div style="margin-top:8px;color:#ffd9d2;">Message automatique : merci de ne pas y répondre.</div>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""
