"""Un dossier avec une cliente, du personnel et des réparateurs, pour les tests de prix."""

import uuid
from datetime import timedelta
from io import BytesIO

from PIL import Image
from sqlalchemy import update

from app.core.horloge import maintenant
from app.modules.comptes.models import Role
from app.modules.devis.models import Devis


def photo() -> bytes:
    sortie = BytesIO()
    Image.new("RGB", (400, 300), "blue").save(sortie, "JPEG")
    return sortie.getvalue()


class DossierPrix:
    def __init__(self, client, db, creer_compte, creer_reparateur_valide, creer_demande) -> None:
        self.http = client
        self.db = db
        self.cliente = creer_compte(Role.CLIENT)
        self.operateur = creer_compte(Role.OPERATEUR)
        self.admin = creer_compte(Role.ADMIN)
        self.creer_reparateur = creer_reparateur_valide
        self.premier = creer_reparateur_valide()
        self.second = creer_reparateur_valide()
        self.id = creer_demande(self.cliente, description="Adresse : rue des Jardins")["id"]
        self.base = f"/api/v1/demandes/{self.id}"

    # Personnel

    def prendre_en_charge(self) -> None:
        reponse = self.http.post(f"{self.base}/prendre-en-charge", headers=self.operateur.headers)
        assert reponse.status_code == 200, reponse.text

    def consulter(self, reparateur, compte=None, **champs):
        corps = {
            "reparateur_id": str(reparateur.utilisateur.id),
            "description": "Climatiseur de 12 000 BTU qui ne refroidit plus",
            **champs,
        }
        return self.http.post(
            f"{self.base}/offres", json=corps, headers=(compte or self.operateur).headers
        )

    def offres(self) -> list[dict]:
        return self.http.get(f"{self.base}/offres", headers=self.operateur.headers).json()

    def envoyer_devis(self, offre_id: str, prix_client: int, compte=None, **champs):
        corps = {"offre_id": offre_id, "prix_client": prix_client, **champs}
        return self.http.post(
            f"{self.base}/devis", json=corps, headers=(compte or self.operateur).headers
        )

    def devis(self, compte=None) -> list[dict]:
        reponse = self.http.get(f"{self.base}/devis", headers=(compte or self.operateur).headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def relancer(self):
        return self.http.post(f"{self.base}/relancer", headers=self.operateur.headers)

    def demande(self) -> dict:
        return self.http.get(self.base, headers=self.operateur.headers).json()

    # Réparateur

    def proposer(self, reparateur, offre_id: str, main_oeuvre=30_000, materiaux=12_000, delai=24):
        corps = {
            "prix_main_oeuvre": main_oeuvre,
            "prix_materiaux": materiaux,
            "delai_heures": delai,
        }
        return self.http.put(
            f"/api/v1/moi/offres/{offre_id}/prix", json=corps, headers=reparateur.headers
        )

    def offre_chiffree(self, reparateur=None, **prix) -> str:
        """Consulte un réparateur qui envoie son prix ; renvoie l'identifiant de l'offre."""
        reparateur = reparateur or self.premier
        offre = self.consulter(reparateur)
        assert offre.status_code in (200, 201), offre.text
        reponse = self.proposer(reparateur, offre.json()["id"], **prix)
        assert reponse.status_code == 200, reponse.text
        return offre.json()["id"]

    def avec_devis(self, prix_client: int = 60_000) -> dict:
        """Mène le dossier jusqu'au devis envoyé, au prix de l'exemple du cahier."""
        self.prendre_en_charge()
        reponse = self.envoyer_devis(self.offre_chiffree(), prix_client)
        assert reponse.status_code == 201, reponse.text
        return reponse.json()

    # Client

    def repondre(self, devis_id: str, action: str, compte=None, **corps):
        return self.http.post(
            f"{self.base}/devis/{devis_id}/{action}",
            json=corps if action == "refuser" else None,
            headers=(compte or self.cliente).headers,
        )

    def ajouter_photo(self) -> str:
        reponse = self.http.post(
            f"{self.base}/pieces-jointes",
            data={"cle_envoi": str(uuid.uuid4())},
            files={"fichier": ("panne.jpg", photo(), "image/jpeg")},
            headers=self.cliente.headers,
        )
        assert reponse.status_code == 201, reponse.text
        return reponse.json()["id"]

    def faire_expirer(self, devis_id: str) -> None:
        """Recule l'échéance : le test n'attend pas 48 heures."""
        self.db.execute(
            update(Devis)
            .where(Devis.id == uuid.UUID(devis_id))
            .values(expire_le=maintenant() - timedelta(seconds=1))
        )
        self.db.commit()
