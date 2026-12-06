"""Crée .env.demo avec des secrets tirés au hasard. Il n'est jamais envoyé sur GitHub.

uv run python scripts/preparer_demo.py
"""

import base64
import secrets
import sys
from pathlib import Path

FICHIER = Path(__file__).resolve().parents[1] / ".env.demo"


def main() -> int:
    if FICHIER.exists():
        # De nouveaux secrets ne correspondraient plus à la base déjà créée.
        print(f"{FICHIER.name} existe déjà : rien n'est changé.")
        return 0
    valeurs = {
        "SECRET_KEY": secrets.token_urlsafe(48),
        "CLE_CHIFFREMENT": base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),
        "POSTGRES_PASSWORD": secrets.token_urlsafe(24),
        "MOT_DE_PASSE_ROLE": secrets.token_urlsafe(24),
    }
    FICHIER.write_text("".join(f"{k}={v}\n" for k, v in valeurs.items()), encoding="utf-8")
    print(f"{FICHIER.name} créé.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
