"""Mène un dossier jusqu'au terrain : acompte, lieu, affectation, photos, validation."""

import uuid
from datetime import timedelta

from sqlalchemy import update

from app.core.horloge import maintenant
from app.modules.interventions.models import Intervention
from tests.prix import DossierPrix, photo

LIEU = {
    "latitude": 5.3364,
    "longitude": -3.9741,
    "adresse": "Immeuble Les Palmiers, 2e étage",
    "contact_nom": "Madame Zadi",
    "contact_telephone": "27 22 44 55 66",
}


def creneau(debut_dans_heures: int = 24, duree_heures: int = 2) -> dict:
    debut = maintenant() + timedelta(hours=debut_dans_heures)
    return {
        "creneau_debut": debut.isoformat(),
        "creneau_fin": (debut + timedelta(hours=duree_heures)).isoformat(),
    }


class DossierTerrain(DossierPrix):
    # Argent et lieu

    def payer(self, montant: int, reference: str | None = None, compte=None, **champs):
        corps = {
            "objet": "acompte",
            "montant": montant,
            "moyen": "wave",
            "reference_externe": reference or f"REF-{uuid.uuid4().hex[:12]}",
            **champs,
        }
        return self.http.post(
            f"{self.base}/paiements", json=corps, headers=(compte or self.admin).headers
        )

    def localiser(self, compte=None, **champs):
        return self.http.put(
            f"{self.base}/localisation",
            json={**LIEU, **champs},
            headers=(compte or self.cliente).headers,
        )

    def donner_photo(self, reparateur) -> None:
        reponse = self.http.put(
            f"/api/v1/admin/reparateurs/{reparateur.utilisateur.id}/photo",
            files={"fichier": ("visage.jpg", photo(), "image/jpeg")},
            headers=self.admin.headers,
        )
        assert reponse.status_code == 200, reponse.text

    def accord(self, prix_client: int = 60_000) -> dict:
        devis = self.avec_devis(prix_client)
        assert self.repondre(devis["id"], "accepter").status_code == 200
        return devis

    def acceptee(self, prix_client: int = 60_000) -> dict:
        devis = self.accord(prix_client)
        assert self.payer(devis["acompte"]).status_code == 201
        return devis

    # Affectation

    def affecter(self, compte=None, **champs):
        return self.http.post(
            f"{self.base}/affecter",
            json={**creneau(), **champs},
            headers=(compte or self.operateur).headers,
        )

    def desaffecter(self, motif: str = "Absent au rendez-vous"):
        return self.http.post(
            f"{self.base}/desaffecter", json={"motif": motif}, headers=self.operateur.headers
        )

    def affectee(self) -> str:
        """Renvoie l'identifiant de l'intervention du premier réparateur."""
        self.acceptee()
        self.donner_photo(self.premier)
        assert self.localiser().status_code == 200
        reponse = self.affecter()
        assert reponse.status_code == 201, reponse.text
        return reponse.json()["id"]

    # Travaux

    def preuve(self, intervention_id: str, phase: str, compte=None, cle=None, contenu=None):
        return self.http.post(
            f"/api/v1/moi/interventions/{intervention_id}/photos",
            data={"cle_envoi": cle or str(uuid.uuid4()), "phase": phase},
            files={"fichier": ("chantier.jpg", contenu or photo(), "image/jpeg")},
            headers=(compte or self.premier).headers,
        )

    def photos(self, intervention_id: str, phase: str, nombre: int = 2) -> list[str]:
        reponses = [self.preuve(intervention_id, phase) for _ in range(nombre)]
        assert all(r.status_code == 201 for r in reponses), [r.text for r in reponses]
        return [r.json()["id"] for r in reponses]

    def agir(self, intervention_id: str, action: str, compte=None, **corps):
        return self.http.post(
            f"/api/v1/moi/interventions/{intervention_id}/{action}",
            json=corps or None,
            headers=(compte or self.premier).headers,
        )

    def en_cours(self) -> str:
        intervention_id = self.affectee()
        self.photos(intervention_id, "avant")
        assert self.agir(intervention_id, "demarrer").status_code == 200
        return intervention_id

    def preuves_envoyees(self) -> str:
        intervention_id = self.en_cours()
        self.photos(intervention_id, "apres")
        reponse = self.agir(intervention_id, "terminer")
        assert reponse.status_code == 200, reponse.text
        return intervention_id

    def complement(self, intervention_id: str, compte=None, **champs):
        corps = {
            "description": "Compresseur à remplacer",
            "prix_main_oeuvre": 5_000,
            "prix_materiaux": 3_000,
            **champs,
        }
        return self.agir(intervention_id, "complement", compte, **corps)

    def mission(self, intervention_id: str, compte=None) -> dict:
        url = f"/api/v1/moi/interventions/{intervention_id}"
        return self.http.get(url, headers=(compte or self.premier).headers).json()

    def vue_client(self) -> dict:
        return self.http.get(f"{self.base}/intervention", headers=self.cliente.headers).json()

    def valider(self, compte=None):
        return self.http.post(f"{self.base}/valider", headers=(compte or self.cliente).headers)

    def faire_vieillir(self, intervention_id: str, heures: int) -> None:
        """Recule la fin des travaux : le test n'attend pas la validation automatique."""
        self.db.execute(
            update(Intervention)
            .where(Intervention.id == uuid.UUID(intervention_id))
            .values(fin_le=maintenant() - timedelta(hours=heures))
        )
        self.db.commit()

    def validee(self) -> str:
        intervention_id = self.preuves_envoyees()
        assert self.valider().status_code == 200
        return intervention_id

    # Argent

    def justificatif(self, intervention_id: str, compte=None) -> str:
        reponse = self.preuve(intervention_id, "justificatif", compte)
        assert reponse.status_code == 201, reponse.text
        return reponse.json()["id"]

    def verser(self, objet: str, montant: int, reparateur=None, compte=None, **champs):
        """Paiement au réparateur ; les matériaux demandent un justificatif."""
        reparateur = reparateur or self.premier
        return self.payer(
            montant,
            compte=compte,
            objet=objet,
            reparateur_id=str(reparateur.utilisateur.id),
            **champs,
        )

    def corriger(self, paiement_id: str, motif: str = "Montant mal saisi"):
        url = f"{self.base}/paiements/{paiement_id}/annuler"
        return self.http.post(url, json={"motif": motif}, headers=self.admin.headers)

    def facturer(self, compte=None):
        return self.http.post(f"{self.base}/facture", headers=(compte or self.admin).headers)

    def facture(self, compte=None) -> dict:
        reponse = self.http.get(f"{self.base}/facture", headers=(compte or self.cliente).headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def facturee(self) -> str:
        intervention_id = self.validee()
        assert self.facturer().status_code == 201
        return intervention_id

    def finances(self) -> dict:
        reponse = self.http.get(f"{self.base}/finances", headers=self.operateur.headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def retenir(
        self,
        montant: int,
        reparateur=None,
        cle: str | None = None,
        motif: str = "Matériaux à récupérer",
    ):
        reparateur = reparateur or self.premier
        corps = {
            "cle_envoi": cle or str(uuid.uuid4()),
            "demande_id": self.id,
            "montant": montant,
            "motif": motif,
        }
        url = f"/api/v1/admin/reparateurs/{reparateur.utilisateur.id}/retenues"
        return self.http.post(url, json=corps, headers=self.admin.headers)

    def imputer(self, montant: int, reparateur=None, cle: str | None = None):
        reparateur = reparateur or self.premier
        corps = {
            "cle_envoi": cle or str(uuid.uuid4()),
            "reparateur_id": str(reparateur.utilisateur.id),
            "montant": montant,
        }
        return self.http.post(f"{self.base}/imputations", json=corps, headers=self.admin.headers)

    def mes_paiements(self, compte=None) -> dict:
        headers = (compte or self.premier).headers
        reponse = self.http.get("/api/v1/moi/paiements", headers=headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def a_payer(self) -> list[dict]:
        return self.http.get("/api/v1/admin/a-payer", headers=self.admin.headers).json()

    # Annulation, litiges, garantie

    def annuler(self, compte=None, **corps):
        headers = (compte or self.cliente).headers
        return self.http.post(f"{self.base}/annuler", json=corps or None, headers=headers)

    def annulation(self, compte=None) -> dict:
        headers = (compte or self.cliente).headers
        reponse = self.http.get(f"{self.base}/annulation", headers=headers)
        assert reponse.status_code == 200, reponse.text
        return reponse.json()

    def ajuster(self, montant_retenu: int, indemnite: int | None = None):
        corps = {"montant_retenu_client": montant_retenu, "motif": "Pièce non reprise"}
        if indemnite is not None:
            corps["indemnite_reparateur"] = indemnite
        return self.http.put(f"{self.base}/annulation", json=corps, headers=self.admin.headers)

    def contester(self, compte=None, motif: str = "Le travail n'est pas conforme"):
        headers = (compte or self.cliente).headers
        return self.http.post(f"{self.base}/litige", json={"motif": motif}, headers=headers)

    def trancher(self, decision: str, **champs):
        corps = {"decision": decision, "motif": "Après visite sur place", **champs}
        url = f"{self.base}/litige/trancher"
        return self.http.post(url, json=corps, headers=self.admin.headers)

    def signaler_panne(self, description: str = "La fuite est revenue", compte=None):
        headers = (compte or self.cliente).headers
        corps = {"description": description}
        return self.http.post(f"{self.base}/garantie", json=corps, headers=headers)

    def planifier_retour(self, retour_id: str, consigne: str = "Reprendre le raccord"):
        corps = {"consigne": consigne, **creneau()}
        url = f"{self.base}/garantie/{retour_id}/planifier"
        return self.http.post(url, json=corps, headers=self.operateur.headers)

    def cloturer_retour(self, retour_id: str, resultat: str, motif: str = "Constaté"):
        corps = {"resultat": resultat, "motif": motif}
        url = f"{self.base}/garantie/{retour_id}/cloturer"
        return self.http.post(url, json=corps, headers=self.operateur.headers)

    # Lectures

    def journal(self) -> list[dict]:
        return self.http.get(f"{self.base}/journal", headers=self.operateur.headers).json()

    def telecharger(self, compte, piece_id: str) -> int:
        url = f"/api/v1/pieces-jointes/{piece_id}/contenu"
        return self.http.get(url, headers=compte.headers).status_code

    def regler(self, cle: str, valeur: int) -> None:
        url = f"/api/v1/admin/parametres/{cle}"
        reponse = self.http.put(url, json={"valeur": valeur}, headers=self.admin.headers)
        assert reponse.status_code == 200, reponse.text
