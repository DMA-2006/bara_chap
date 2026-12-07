"""Test de charge : des clients, des réparateurs et le bureau utilisent l'API en même temps.

Les comptes et leurs jetons viennent de la simulation. Voir docs/tests-de-charge.md.

Les proportions sont une hypothèse (beaucoup de consultations, peu de créations) : à
revoir quand l'usage réel sera connu.
"""

import json
import os
import random
import uuid
from pathlib import Path

from locust import FastHttpUser, between, events, task

COMPTES = json.loads(
    Path(os.environ.get("FICHIER_COMPTES", "/donnees/sorties/comptes.json")).read_text("utf-8")
)
# Seuils au-delà desquels le test échoue (utile en intégration continue).
ECHECS_MAX = float(os.environ.get("CHARGE_ECHECS_MAX", "0.01"))
P95_MAX_MS = float(os.environ.get("CHARGE_P95_MAX_MS", "1500"))


class Connecte(FastHttpUser):
    abstract = True
    wait_time = between(1, 3)
    compte: dict

    def on_start(self) -> None:
        self.entetes = {"Authorization": f"Bearer {self.compte['jeton']}"}

    def lire(self, chemin: str, nom: str | None = None) -> None:
        # « nom » regroupe les adresses qui ne diffèrent que par un identifiant.
        self.client.get(f"/api/v1{chemin}", name=nom or chemin, headers=self.entetes)


class Client(Connecte):
    weight = 6

    def on_start(self) -> None:
        self.compte = random.choice([c for c in COMPTES["clients"] if c["demandes"]])
        super().on_start()

    def une_demande(self) -> str:
        return random.choice(self.compte["demandes"])

    @task(5)
    def mes_demandes(self) -> None:
        self.lire("/demandes")

    @task(4)
    def le_dossier(self) -> None:
        self.lire(f"/demandes/{self.une_demande()}", "/demandes/{id}")

    @task(3)
    def les_messages(self) -> None:
        self.lire(f"/demandes/{self.une_demande()}/messages", "/demandes/{id}/messages")

    @task(2)
    def le_devis(self) -> None:
        self.lire(f"/demandes/{self.une_demande()}/devis", "/demandes/{id}/devis")

    @task(1)
    def nouvelle_demande(self) -> None:
        self.client.post(
            "/api/v1/demandes",
            json={
                "cle_envoi": str(uuid.uuid4()),
                "categorie": "plomberie",
                "urgence": "normale",
                "description": "Demande du test de charge",
                "commune": "cocody",
            },
            name="POST /demandes",
            headers=self.entetes,
        )


class Reparateur(Connecte):
    weight = 3

    def on_start(self) -> None:
        self.compte = random.choice(COMPTES["reparateurs"])
        super().on_start()

    @task(4)
    def mes_offres(self) -> None:
        self.lire("/moi/offres")

    @task(4)
    def mes_missions(self) -> None:
        self.lire("/moi/interventions")

    @task(1)
    def mes_paiements(self) -> None:
        self.lire("/moi/paiements")


class Bureau(Connecte):
    weight = 1

    def on_start(self) -> None:
        self.compte = COMPTES["operateur"]
        super().on_start()

    @task(4)
    def les_demandes(self) -> None:
        self.lire("/demandes")

    @task(2)
    def les_reparateurs(self) -> None:
        self.lire("/reparateurs")

    @task(1)
    def la_sante(self) -> None:
        self.lire("/health")


@events.quitting.add_listener
def juger(environment, **_) -> None:
    total = environment.stats.total
    p95 = total.get_response_time_percentile(0.95) or 0
    resume = (
        f"{total.num_requests} requêtes, {total.total_rps:.1f} par seconde, "
        f"{total.fail_ratio:.2%} d'erreurs, 95 % des réponses en {p95:.0f} ms"
    )
    if total.fail_ratio > ECHECS_MAX or p95 > P95_MAX_MS:
        print(f"ÉCHEC : {resume}")
        environment.process_exit_code = 1
    else:
        print(f"RÉUSSI : {resume}")
