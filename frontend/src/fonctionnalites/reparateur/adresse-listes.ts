/**
 * Les filtres et la page des listes du prestataire vivent dans l'adresse
 * (`/reparateur/missions?filtre=terminees&q=cocody&page=2`) : le retour arrière retrouve la
 * même liste, au même endroit. Ce qui est inconnu ou mal formé est ignoré.
 */
import { METIERS, type Metier, type Urgence } from '@/api/demandes'
import { lirePage } from '@/composants/ui/paginer'

import { FILTRES_MISSIONS, type FiltreMissions } from './activite'
import { FILTRES_VIDES, type FiltresOpportunites, RAYONS_KM } from './filtres-opportunites'

type Adresse = Record<string, unknown>

const texte = (valeur: unknown): string | undefined =>
  typeof valeur === 'string' && valeur.trim() ? valeur.slice(0, 100) : undefined

function liste<T extends string>(valeur: unknown, permises: readonly T[]): T[] | undefined {
  const brutes = Array.isArray(valeur) ? valeur : typeof valeur === 'string' ? valeur.split(',') : []
  const gardees = brutes.filter((v): v is T => typeof v === 'string' && (permises as readonly string[]).includes(v))
  return gardees.length > 0 ? [...new Set(gardees)] : undefined
}

/** Retire les clés vides : l'adresse reste courte. */
function compacter<T extends object>(objet: T): T {
  return Object.fromEntries(Object.entries(objet).filter(([, v]) => v !== undefined)) as T
}

// ---------------------------------------------------------------- Mes missions

export type RechercheMissions = { q?: string; filtre?: FiltreMissions; page?: number }

export function lireRechercheMissions(adresse: Adresse): RechercheMissions {
  const filtre =
    typeof adresse.filtre === 'string' && adresse.filtre in FILTRES_MISSIONS
      ? (adresse.filtre as FiltreMissions)
      : undefined
  return compacter({ q: texte(adresse.q), filtre, page: lirePage(adresse.page) })
}

// ---------------------------------------------------------------- Mes paiements

export const ONGLETS_PAIEMENTS = {
  tout: 'Tout',
  a_recevoir: 'À recevoir',
  recus: 'Reçus',
  retenues: 'Retenues',
} as const
export type OngletPaiements = keyof typeof ONGLETS_PAIEMENTS

export type RecherchePaiements = { q?: string; onglet?: Exclude<OngletPaiements, 'tout'>; page?: number }

export function lireRecherchePaiements(adresse: Adresse): RecherchePaiements {
  const onglet =
    typeof adresse.onglet === 'string' && adresse.onglet in ONGLETS_PAIEMENTS && adresse.onglet !== 'tout'
      ? (adresse.onglet as Exclude<OngletPaiements, 'tout'>)
      : undefined
  return compacter({ q: texte(adresse.q), onglet, page: lirePage(adresse.page) })
}

// ---------------------------------------------------------------- Opportunités

const URGENCES: readonly Urgence[] = ['critique', 'urgente', 'normale']

export type RechercheOpportunites = {
  q?: string
  rayon?: number
  urgences?: Urgence[]
  metiers?: Metier[]
  vue?: 'carte'
  page?: number
}

export function lireRechercheOpportunites(adresse: Adresse): RechercheOpportunites {
  const rayon = Number(adresse.rayon)
  return compacter({
    q: texte(adresse.q),
    rayon: (RAYONS_KM as readonly number[]).includes(rayon) ? rayon : undefined,
    urgences: liste(adresse.urgences, URGENCES),
    metiers: liste(adresse.metiers, Object.keys(METIERS) as Metier[]),
    vue: adresse.vue === 'carte' ? ('carte' as const) : undefined,
    page: lirePage(adresse.page),
  })
}

export function filtresDepuisAdresse(r: RechercheOpportunites): FiltresOpportunites {
  return {
    ...FILTRES_VIDES,
    texte: r.q ?? '',
    rayonKm: r.rayon ?? null,
    urgences: r.urgences ?? [],
    metiers: r.metiers ?? [],
  }
}

/** Les filtres choisis, rangés dans l'adresse (la vue est gardée, la page revient à 1). */
export function adresseDepuisFiltres(f: FiltresOpportunites, vue?: 'carte'): RechercheOpportunites {
  return lireRechercheOpportunites({
    q: f.texte,
    rayon: f.rayonKm ?? undefined,
    urgences: [...f.urgences],
    metiers: [...f.metiers],
    vue,
  })
}
