from pydantic import BaseModel, Field


class MoisClient(BaseModel):
    mois: str = Field(examples=["2026-12"])
    demandes: int
    # Devis acceptés ce mois-là (date de l'accord), en FCFA.
    depenses: int


class ActiviteClient(BaseModel):
    series: list[MoisClient]
    demandes_en_cours: int
    demandes_terminees: int
    depenses_total: int


class MoisPrestataire(BaseModel):
    mois: str = Field(examples=["2026-12"])
    # Missions confiées ce mois-là (date d'affectation).
    missions: int
    # Main-d'œuvre des missions validées ce mois-là, en FCFA.
    gains: int


class ActivitePrestataire(BaseModel):
    series: list[MoisPrestataire]
    missions_en_cours: int
    missions_terminees: int
    gains_total: int
    # Pas encore de notation par les clients.
    note: float | None = None


class MonActivite(BaseModel):
    client: ActiviteClient | None = None
    prestataire: ActivitePrestataire | None = None


class MoisEquipe(BaseModel):
    mois: str = Field(examples=["2026-12"])
    demandes_creees: int
    interventions_terminees: int
    # Devis acceptés ce mois-là, en FCFA.
    volume: int


class ActiviteEquipe(BaseModel):
    series: list[MoisEquipe]
    prestataires_a_examiner: int
    demandes_a_traiter: int
