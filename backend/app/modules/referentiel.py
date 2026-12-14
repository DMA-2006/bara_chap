"""Listes fermées du métier. Ajouter une valeur ici ne demande aucune migration."""

import math
from dataclasses import dataclass
from enum import StrEnum


class Commune(StrEnum):
    """Où BARA'CHAP intervient : les communes du district d'Abidjan, puis les villes de
    l'intérieur du pays. Ajouter une ville ici ne demande aucune migration."""

    # District d'Abidjan
    ABOBO = "abobo"
    ADJAME = "adjame"
    ANYAMA = "anyama"
    ATTECOUBE = "attecoube"
    BINGERVILLE = "bingerville"
    COCODY = "cocody"
    KOUMASSI = "koumassi"
    MARCORY = "marcory"
    PLATEAU = "plateau"
    PORT_BOUET = "port_bouet"
    SONGON = "songon"
    TREICHVILLE = "treichville"
    YOPOUGON = "yopougon"
    # Intérieur du pays
    ABENGOUROU = "abengourou"
    ABOISSO = "aboisso"
    ADZOPE = "adzope"
    AGBOVILLE = "agboville"
    ASSINIE = "assinie"
    BONDOUKOU = "bondoukou"
    BONGOUANOU = "bongouanou"
    BOUAFLE = "bouafle"
    BOUAKE = "bouake"
    BOUNA = "bouna"
    BOUNDIALI = "boundiali"
    DABOU = "dabou"
    DALOA = "daloa"
    DANANE = "danane"
    DIMBOKRO = "dimbokro"
    DIVO = "divo"
    DUEKOUE = "duekoue"
    FERKESSEDOUGOU = "ferkessedougou"
    GAGNOA = "gagnoa"
    GRAND_BASSAM = "grand_bassam"
    GRAND_LAHOU = "grand_lahou"
    GUIGLO = "guiglo"
    ISSIA = "issia"
    JACQUEVILLE = "jacqueville"
    KATIOLA = "katiola"
    KORHOGO = "korhogo"
    LAKOTA = "lakota"
    MAN = "man"
    MANKONO = "mankono"
    ODIENNE = "odienne"
    OUME = "oume"
    SAN_PEDRO = "san_pedro"
    SASSANDRA = "sassandra"
    SEGUELA = "seguela"
    SINFRA = "sinfra"
    SOUBRE = "soubre"
    TIASSALE = "tiassale"
    TOUBA = "touba"
    TOUMODI = "toumodi"
    YAMOUSSOUKRO = "yamoussoukro"


# Rectangle autour de la Côte d'Ivoire : il arrête les positions impossibles (valeurs
# d'exemple, latitude et longitude inversées, autre pays), sans tracer la frontière exacte.
LATITUDES_PAYS = (4.30, 10.80)
LONGITUDES_PAYS = (-8.70, -2.40)


def dans_le_pays(latitude: float, longitude: float) -> bool:
    return (
        LATITUDES_PAYS[0] <= latitude <= LATITUDES_PAYS[1]
        and LONGITUDES_PAYS[0] <= longitude <= LONGITUDES_PAYS[1]
    )


# Géographie : centres approximatifs des communes, sans service externe.

RAYON_TERRE_KM = 6371.0
ABIDJAN = "Abidjan"


@dataclass(frozen=True)
class Centre:
    libelle: str
    latitude: float
    longitude: float
    # « Abidjan » pour les communes du district, rien pour les villes de l'intérieur.
    ville: str | None = None


# Valeurs publiques arrondies (≈ centre-ville ou mairie) : assez pour trouver la commune la
# plus proche et estimer une distance, pas pour guider quelqu'un.
CENTRES: dict[Commune, Centre] = {
    Commune.ABOBO: Centre("Abobo", 5.4250, -4.0200, ABIDJAN),
    Commune.ADJAME: Centre("Adjamé", 5.3650, -4.0230, ABIDJAN),
    Commune.ANYAMA: Centre("Anyama", 5.4947, -4.0517, ABIDJAN),
    Commune.ATTECOUBE: Centre("Attécoubé", 5.3420, -4.0450, ABIDJAN),
    Commune.BINGERVILLE: Centre("Bingerville", 5.3550, -3.8850, ABIDJAN),
    Commune.COCODY: Centre("Cocody", 5.3600, -3.9800, ABIDJAN),
    Commune.KOUMASSI: Centre("Koumassi", 5.2950, -3.9550, ABIDJAN),
    Commune.MARCORY: Centre("Marcory", 5.3050, -3.9850, ABIDJAN),
    Commune.PLATEAU: Centre("Plateau", 5.3250, -4.0200, ABIDJAN),
    Commune.PORT_BOUET: Centre("Port-Bouët", 5.2550, -3.9300, ABIDJAN),
    Commune.SONGON: Centre("Songon", 5.3150, -4.2600, ABIDJAN),
    Commune.TREICHVILLE: Centre("Treichville", 5.2980, -4.0060, ABIDJAN),
    Commune.YOPOUGON: Centre("Yopougon", 5.3400, -4.0850, ABIDJAN),
    Commune.ABENGOUROU: Centre("Abengourou", 6.7297, -3.4964),
    Commune.ABOISSO: Centre("Aboisso", 5.4667, -3.2000),
    Commune.ADZOPE: Centre("Adzopé", 6.1069, -3.8603),
    Commune.AGBOVILLE: Centre("Agboville", 5.9281, -4.2131),
    Commune.ASSINIE: Centre("Assinie", 5.1300, -3.3000),
    Commune.BONDOUKOU: Centre("Bondoukou", 8.0400, -2.8000),
    Commune.BONGOUANOU: Centre("Bongouanou", 6.6500, -4.2000),
    Commune.BOUAFLE: Centre("Bouaflé", 6.9900, -5.7442),
    Commune.BOUAKE: Centre("Bouaké", 7.6900, -5.0300),
    Commune.BOUNA: Centre("Bouna", 9.2667, -3.0000),
    Commune.BOUNDIALI: Centre("Boundiali", 9.5167, -6.4833),
    Commune.DABOU: Centre("Dabou", 5.3256, -4.3767),
    Commune.DALOA: Centre("Daloa", 6.8774, -6.4502),
    Commune.DANANE: Centre("Danané", 7.2667, -8.1500),
    Commune.DIMBOKRO: Centre("Dimbokro", 6.6500, -4.7000),
    Commune.DIVO: Centre("Divo", 5.8372, -5.3572),
    Commune.DUEKOUE: Centre("Duékoué", 6.7333, -7.3500),
    Commune.FERKESSEDOUGOU: Centre("Ferkessédougou", 9.6000, -5.2000),
    Commune.GAGNOA: Centre("Gagnoa", 6.1319, -5.9506),
    Commune.GRAND_BASSAM: Centre("Grand-Bassam", 5.2118, -3.7388),
    Commune.GRAND_LAHOU: Centre("Grand-Lahou", 5.1400, -5.0200),
    Commune.GUIGLO: Centre("Guiglo", 6.5436, -7.4933),
    Commune.ISSIA: Centre("Issia", 6.4922, -6.5856),
    Commune.JACQUEVILLE: Centre("Jacqueville", 5.2000, -4.4167),
    Commune.KATIOLA: Centre("Katiola", 8.1333, -5.1000),
    Commune.KORHOGO: Centre("Korhogo", 9.4580, -5.6296),
    Commune.LAKOTA: Centre("Lakota", 5.8500, -5.6833),
    Commune.MAN: Centre("Man", 7.4125, -7.5538),
    Commune.MANKONO: Centre("Mankono", 8.0586, -6.1897),
    Commune.ODIENNE: Centre("Odienné", 9.5100, -7.5692),
    Commune.OUME: Centre("Oumé", 6.3833, -5.4167),
    Commune.SAN_PEDRO: Centre("San-Pédro", 4.7485, -6.6363),
    Commune.SASSANDRA: Centre("Sassandra", 4.9500, -6.0833),
    Commune.SEGUELA: Centre("Séguéla", 7.9611, -6.6731),
    Commune.SINFRA: Centre("Sinfra", 6.6167, -5.9167),
    Commune.SOUBRE: Centre("Soubré", 5.7856, -6.6083),
    Commune.TIASSALE: Centre("Tiassalé", 5.8983, -4.8228),
    Commune.TOUBA: Centre("Touba", 8.2833, -7.6833),
    Commune.TOUMODI: Centre("Toumodi", 6.5500, -5.0167),
    Commune.YAMOUSSOUKRO: Centre("Yamoussoukro", 6.8276, -5.2893),
}

Point = tuple[float, float]


def centre(commune: str) -> Centre | None:
    """Le centre d'une commune stockée en texte ; rien pour une valeur inconnue."""
    try:
        return CENTRES[Commune(commune)]
    except ValueError:
        return None


def distance_km(a: Point, b: Point) -> float:
    """Distance à vol d'oiseau (formule de Haversine), en kilomètres."""
    lat_a, lng_a, lat_b, lng_b = map(math.radians, (*a, *b))
    h = (
        math.sin((lat_b - lat_a) / 2) ** 2
        + math.cos(lat_a) * math.cos(lat_b) * math.sin((lng_b - lng_a) / 2) ** 2
    )
    return 2 * RAYON_TERRE_KM * math.asin(min(1.0, math.sqrt(h)))


def commune_la_plus_proche(latitude: float, longitude: float) -> tuple[Commune, float]:
    """La commune dont le centre est le plus proche, et la distance à ce centre (km)."""
    return min(
        (
            (commune, distance_km((latitude, longitude), (c.latitude, c.longitude)))
            for commune, c in CENTRES.items()
        ),
        key=lambda paire: paire[1],
    )


class Metier(StrEnum):
    """Les services proposés. Stockés en texte : en ajouter un ne demande pas de migration."""

    CLIMATISATION = "climatisation"
    PLOMBERIE = "plomberie"
    ELECTRICITE = "electricite"
    MENUISERIE = "menuiserie"
    MACONNERIE = "maconnerie"
    PEINTURE = "peinture"
    CARRELAGE = "carrelage"
    SOUDURE = "soudure"
    SERRURERIE = "serrurerie"
    VITRERIE = "vitrerie"
    ELECTROMENAGER = "electromenager"
    INFORMATIQUE = "informatique"
    VIDEOSURVEILLANCE = "videosurveillance"
    GROUPE_ELECTROGENE = "groupe_electrogene"
    NETTOYAGE = "nettoyage"
    JARDINAGE = "jardinage"
    DEMENAGEMENT = "demenagement"
    AUTRE = "autre"
