"""Mise en page HTML des e-mails : le texte brut reste la version de référence.

Le message part en deux versions (texte et HTML) ; le client de messagerie choisit. Règles :
- aucune image ni ressource externe : rien ne se charge, rien ne signale que le message a été lu ;
- aucun lien : un code de connexion n'a pas à en contenir, et un lien dans un e-mail
  de sécurité est ce que les hameçonneurs imitent ;
- tout le texte est échappé, car il peut contenir des données saisies par des utilisateurs ;
- mise en page par tableaux et styles dans les balises : seule façon fiable de s'afficher
  partout (Gmail, Outlook, téléphones).

Un paragraphe réduit à un nombre de 4 à 8 chiffres est un code : il s'affiche comme un ticket.
Le bloc « Besoin d'aide ? » n'apparaît que si un contact est configuré (CONTACT_AIDE) : on
n'affiche jamais un numéro inventé.
"""

import re
from html import escape

COULEUR_ENCRE = "#14213d"
COULEUR_ORANGE = "#f77f00"
COULEUR_VERT = "#009e60"
COULEUR_JAUNE = "#f6c445"
POLICE = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
POLICE_CODE = "'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace"

# Liseré d'en-tête : blocs de couleurs qui rappellent un tissu wax.
_MOTIF = (COULEUR_ORANGE, COULEUR_ENCRE, COULEUR_VERT, COULEUR_JAUNE) * 3

_PREFIXE_SUJET = "BARA'CHAP : "
_CODE = re.compile(r"\d{4,8}")

_STYLE_PARAGRAPHE = (
    f"margin:0 0 16px;font-family:{POLICE};font-size:15px;line-height:1.6;color:#374151;"
)
# Le décalage à gauche compense l'espacement ajouté après le dernier chiffre : le code
# reste centré, et un copier-coller ne prend que les chiffres.
_STYLE_CODE = (
    "padding:14px 14px 14px 22px;text-align:center;"
    f"font-family:{POLICE_CODE};font-size:34px;font-weight:700;letter-spacing:8px;"
    f"color:{COULEUR_ENCRE};"
)


def titre_depuis(sujet: str) -> str:
    """« BARA'CHAP : votre code de connexion » devient « Votre code de connexion »."""
    titre = sujet.removeprefix(_PREFIXE_SUJET).strip()
    return titre[:1].upper() + titre[1:]


def _motif() -> str:
    cases = "".join(
        f'<td width="8%" height="6" style="height:6px;line-height:6px;font-size:0;'
        f'background:{couleur};">&nbsp;</td>'
        for couleur in _MOTIF
    )
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        f'style="border-radius:12px 12px 0 0;"><tr>{cases}</tr></table>'
    )


def _ticket(code: str) -> str:
    """Le code dans un cadre pointillé, comme un reçu d'artisan."""
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
        'style="margin:4px 0 20px;"><tr>'
        f'<td align="center" style="background:#fff7ed;border:2px dashed {COULEUR_ORANGE};'
        'border-radius:10px;padding:12px 12px 6px;">'
        f'<div style="font-family:{POLICE};font-size:11px;font-weight:700;letter-spacing:2px;'
        f'color:#b45309;text-transform:uppercase;">Votre code</div>'
        f'<div style="{_STYLE_CODE}">{escape(code)}</div>'
        "</td></tr></table>"
    )


def _bloc(paragraphe: str) -> str:
    if _CODE.fullmatch(paragraphe):
        return _ticket(paragraphe)
    lignes = "<br>".join(escape(ligne) for ligne in paragraphe.split("\n"))
    return f'<p style="{_STYLE_PARAGRAPHE}">{lignes}</p>'


def _aide(contact: str) -> str:
    if not contact.strip():
        return ""
    return (
        '<tr><td style="padding:4px 28px 24px;">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
        f'<tr><td style="background:#f0fdf4;border-left:4px solid {COULEUR_VERT};'
        f"border-radius:6px;padding:14px 16px;font-family:{POLICE};font-size:14px;"
        'line-height:1.5;color:#14532d;">'
        '<strong style="display:block;margin-bottom:2px;font-size:15px;">'
        f"Besoin d'aide ?</strong>{escape(contact.strip())}"
        "</td></tr></table></td></tr>"
    )


def en_html(sujet: str, texte: str, contact_aide: str = "") -> str:
    paragraphes = [p.strip() for p in re.split(r"\n\s*\n", texte.strip()) if p.strip()]
    corps = "\n".join(_bloc(p) for p in paragraphes)
    titre = escape(titre_depuis(sujet))
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{titre}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" \
style="background:#f3f4f6;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" \
style="max-width:540px;background:#ffffff;border-radius:12px;">
<tr><td style="padding:0;">{_motif()}</td></tr>
<tr><td style="background:{COULEUR_ENCRE};padding:22px 28px 20px;font-family:{POLICE};">
<div style="font-size:22px;font-weight:700;letter-spacing:1px;color:#ffffff;">BARA\
<span style="color:{COULEUR_ORANGE};">'</span>CHAP</div>
<div style="margin-top:4px;font-size:12px;letter-spacing:.5px;color:#cbd5e1;">\
Réparations et petits travaux · Abidjan</div>
</td></tr>
<tr><td style="padding:28px 28px 8px;">
<h1 style="margin:0 0 18px;font-family:{POLICE};font-size:21px;line-height:1.3;\
color:{COULEUR_ENCRE};">{titre}</h1>
{corps}
</td></tr>
{_aide(contact_aide)}
<tr><td style="padding:16px 28px 22px;border-top:1px solid #e5e7eb;font-family:{POLICE};\
font-size:12px;line-height:1.6;color:#6b7280;">BARA'CHAP · Abidjan, Côte d'Ivoire<br>\
Message automatique : merci de ne pas y répondre.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""
