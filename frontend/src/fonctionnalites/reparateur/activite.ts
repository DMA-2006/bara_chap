/**
 * Logique du tableau de bord prestataire : l'historique d'activité (comme la liste des
 * transactions de Wave), regroupé par période, la série des gains et le tri des missions.
 */
import { METIERS } from '@/api/demandes'
import { OBJETS_PAIEMENT } from '@/api/paiements'
import { type ActivitePrestataire, type MonProfilPrestataire, REALISATIONS_MAX } from '@/api/profil-prestataire'
import { type Mission, type MesPaiements, missionActive, type OffreRecue } from '@/api/reparateur'
import { normaliser } from '@/fonctionnalites/reparateur/filtres-opportunites'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { COMMUNES_ABIDJAN } from '@/lib/validation'

const FUSEAU = 'Africa/Abidjan'

export type GenreActivite = 'paiement' | 'mission_validee' | 'mission_terminee' | 'prix_demande' | 'retenue'

export type LigneActivite = {
  cle: string
  genre: GenreActivite
  date: string
  titre: string
  detail: string
  /** Montant signé (positif : reçu ; négatif : retenu), ou rien. */
  montant?: number
  missionId?: string
  offreId?: string
}

/** Les événements récents, du plus récent au plus ancien. */
export function construireActivite(
  missions: readonly Mission[],
  paiements: MesPaiements | undefined,
  offres: readonly OffreRecue[],
): LigneActivite[] {
  const lignes: LigneActivite[] = []
  for (const m of missions) {
    const lieu = `${METIERS[m.categorie]} · ${libelleCommune(m.commune)}`
    if (m.validee_le) {
      lignes.push({
        cle: `v-${m.id}`,
        genre: 'mission_validee',
        date: m.validee_le,
        titre: 'Mission validée',
        detail: lieu,
        montant: m.prix_main_oeuvre,
        missionId: m.id,
      })
    } else if (m.fin_le) {
      lignes.push({
        cle: `t-${m.id}`,
        genre: 'mission_terminee',
        date: m.fin_le,
        titre: 'Travaux terminés',
        detail: `${lieu} · en attente du client`,
        missionId: m.id,
      })
    }
  }
  for (const p of paiements?.paiements ?? []) {
    lignes.push({
      cle: `p-${p.id}`,
      genre: 'paiement',
      date: p.cree_le,
      titre: 'Paiement reçu',
      detail: `${OBJETS_PAIEMENT[p.objet]} · ${p.reference}`,
      montant: p.montant,
    })
  }
  for (const [i, r] of (paiements?.retenues ?? []).entries()) {
    lignes.push({
      cle: `r-${r.reference}-${i}`,
      genre: 'retenue',
      date: r.cree_le,
      titre: 'Retenue',
      detail: `${r.reference} · ${r.motif}`,
      montant: -r.montant,
    })
  }
  for (const o of offres) {
    lignes.push({
      cle: `o-${o.id}`,
      genre: 'prix_demande',
      date: o.sollicitee_le,
      titre: 'Prix demandé par BARA’CHAP',
      detail: `${METIERS[o.categorie]} · ${libelleCommune(o.commune)}`,
      offreId: o.id,
    })
  }
  return lignes.sort((a, b) => b.date.localeCompare(a.date))
}

const jourLocal = new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU })

/** Les lignes regroupées : « Aujourd'hui », « Hier », « Cette semaine », « Plus tôt ». */
export function grouperParPeriode<T extends { date: string }>(
  lignes: readonly T[],
  maintenant: Date = new Date(),
): { titre: string; lignes: T[] }[] {
  const aujourdhui = jourLocal.format(maintenant)
  const hier = jourLocal.format(new Date(maintenant.getTime() - 86_400_000))
  const semaine = jourLocal.format(new Date(maintenant.getTime() - 7 * 86_400_000))
  const groupes = new Map<string, T[]>()
  for (const ligne of lignes) {
    const jour = jourLocal.format(new Date(ligne.date))
    const titre =
      jour === aujourdhui ? 'Aujourd’hui' : jour === hier ? 'Hier' : jour > semaine ? 'Cette semaine' : 'Plus tôt'
    groupes.set(titre, [...(groupes.get(titre) ?? []), ligne])
  }
  return [...groupes].map(([titre, l]) => ({ titre, lignes: l }))
}

const moisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })

/** « 2026-12 » → « déc. » (sans point final pour gagner de la place : « déc »). */
export function libelleMois(mois: string): string {
  return moisCourt.format(new Date(`${mois}-01T00:00:00Z`)).replace('.', '')
}

/** Les gains des 6 derniers mois, et ceux du mois en cours. */
export function serieGains(activite: ActivitePrestataire | null | undefined) {
  const series = activite?.series ?? []
  const courant = series.at(-1)
  return {
    donnees: series.map((s) => ({ libelle: libelleMois(s.mois), valeur: s.gains })),
    gainsDuMois: courant?.gains ?? 0,
    missionsDuMois: courant?.missions ?? 0,
  }
}

export type FiltreMissions = 'actives' | 'attente' | 'terminees' | 'toutes'

export const FILTRES_MISSIONS: Readonly<Record<FiltreMissions, string>> = {
  actives: 'À faire',
  attente: 'En attente',
  terminees: 'Terminées',
  toutes: 'Toutes',
}

function dansFiltre(m: Mission, filtre: FiltreMissions): boolean {
  switch (filtre) {
    case 'actives':
      return missionActive(m)
    case 'attente':
      return m.etat === 'preuves_envoyees' || m.etat === 'en_litige'
    case 'terminees':
      return m.etat === 'validee' || m.etat === 'annulee'
    case 'toutes':
      return true
  }
}

/** Missions d'un filtre, cherchées par référence, service, commune ou client. */
export function filtrerMissions(missions: readonly Mission[], filtre: FiltreMissions, texte: string): Mission[] {
  const mots = normaliser(texte).split(/\s+/).filter(Boolean)
  return missions
    .filter((m) => dansFiltre(m, filtre))
    .filter((m) => {
      if (mots.length === 0) return true
      const cherchable = normaliser(
        [
          m.reference,
          METIERS[m.categorie],
          libelleCommune(m.commune),
          m.description ?? '',
          m.lieu?.entreprise_nom ?? '',
          m.lieu?.adresse ?? '',
        ].join(' '),
      )
      return mots.every((mot) => cherchable.includes(mot))
    })
    .sort((a, b) =>
      missionActive(a) && missionActive(b)
        ? a.creneau_debut.localeCompare(b.creneau_debut)
        : b.creneau_debut.localeCompare(a.creneau_debut),
    )
}

/** Vrai si le créneau de la mission commence aujourd'hui (heure d'Abidjan). */
export function estAujourdhui(iso: string, maintenant: Date = new Date()): boolean {
  return jourLocal.format(new Date(iso)) === jourLocal.format(maintenant)
}

/** Le titre de la carte de mission : un créneau passé reste à faire, il n'est pas « prochain ». */
export function titreProchaine(
  mission: Pick<Mission, 'creneau_debut' | 'creneau_fin' | 'etat'>,
  maintenant: Date = new Date(),
): string {
  if (mission.etat === 'en_cours') return 'Mission en cours'
  if (estAujourdhui(mission.creneau_debut, maintenant)) return 'Aujourd’hui'
  return new Date(mission.creneau_fin) < maintenant ? 'En retard' : 'Prochaine mission'
}

/**
 * Le mois en cours comparé au meilleur des 6 derniers mois (missions et gains). Sans aucun
 * mois actif, le record vaut 0 et les anneaux restent vides.
 */
export function moisEtRecord(activite: ActivitePrestataire | null | undefined) {
  const series = activite?.series ?? []
  const courant = series.at(-1)
  return {
    missions: courant?.missions ?? 0,
    gains: courant?.gains ?? 0,
    recordMissions: Math.max(0, ...series.map((s) => s.missions)),
    recordGains: Math.max(0, ...series.map((s) => s.gains)),
  }
}

/** Le nombre de badges de confiance possibles (email_confirme, photo, telephone, reference, valide). */
export const BADGES_MAX = 5
const JOURS_SEMAINE = 7

export type AxeProfil = { libelle: string; part: number; valeur: string }

/**
 * Les six axes du radar « Mon profil », chacun entre 0 et 1 : photo (oui / non), jours ouverts
 * sur 7, réalisations sur le maximum permis, badges sur 5, disponibilité (oui / non) et
 * communes couvertes sur les 13 d'Abidjan.
 */
export function axesProfil(
  profil: Pick<MonProfilPrestataire, 'a_photo' | 'horaires' | 'realisations' | 'badges' | 'disponible' | 'communes'>,
): AxeProfil[] {
  const jours = new Set(profil.horaires.map((h) => h.jour)).size
  const realisations = profil.realisations.length
  const badges = profil.badges.length
  const zones = profil.communes.length
  return [
    { libelle: 'Photo', part: profil.a_photo ? 1 : 0, valeur: profil.a_photo ? 'Oui' : 'Non' },
    { libelle: 'Horaires', part: Math.min(1, jours / JOURS_SEMAINE), valeur: `${jours} j/7` },
    {
      libelle: 'Réalisations',
      part: Math.min(1, realisations / REALISATIONS_MAX),
      valeur: `${realisations}/${REALISATIONS_MAX}`,
    },
    { libelle: 'Badges', part: Math.min(1, badges / BADGES_MAX), valeur: `${badges}/${BADGES_MAX}` },
    { libelle: 'Disponible', part: profil.disponible ? 1 : 0, valeur: profil.disponible ? 'Oui' : 'Non' },
    {
      libelle: 'Zones',
      part: Math.min(1, zones / COMMUNES_ABIDJAN.length),
      valeur: `${zones} commune${zones > 1 ? 's' : ''}`,
    },
  ]
}

/**
 * Le taux de réponse aux demandes de prix : les offres auxquelles le prestataire a répondu
 * (prix envoyé, retenu, écarté, ou renoncement) sur toutes celles reçues. `null` sans offre.
 */
export function tauxReponse(
  offres: readonly Pick<OffreRecue, 'statut'>[],
): { repondues: number; total: number } | null {
  if (offres.length === 0) return null
  return { repondues: offres.filter((o) => o.statut !== 'sollicitee').length, total: offres.length }
}
