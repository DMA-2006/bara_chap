/**
 * Le tableau de bord de l'équipe et les prestataires intéressés par une demande.
 *
 * `GET /admin/activite` : six mois (du plus ancien au mois en cours, découpés en UTC = heure
 * d'Abidjan) et deux compteurs. `GET /demandes/{id}/interets` : réservé au personnel.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import { CLE_DEMANDES } from '@/api/demandes'
import type { Schema } from '@/api/types'

export type ActiviteEquipe = Schema<'ActiviteEquipe'>
export type MoisEquipe = Schema<'MoisEquipe'>
export type InteretInterne = Schema<'InteretInterne'>

export const requeteActiviteEquipe = queryOptions({
  queryKey: ['activite-equipe'],
  queryFn: () => exiger(api.GET('/api/v1/admin/activite')),
  refetchInterval: 60_000,
})

export const requeteInterets = (demandeId: string) =>
  queryOptions({
    queryKey: [...CLE_DEMANDES, demandeId, 'interets'],
    queryFn: () =>
      exiger(api.GET('/api/v1/demandes/{demande_id}/interets', { params: { path: { demande_id: demandeId } } })),
    // Les prestataires se signalent depuis leur téléphone : on relit tant que le dossier est ouvert.
    refetchInterval: 30_000,
  })

const moisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })
const moisLong = new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' })

function dateDuMois(mois: string): Date {
  const [annee = 1970, numero = 1] = mois.split('-').map(Number)
  return new Date(Date.UTC(annee, numero - 1, 1))
}

/** « 2026-12 » → « déc. » (libellé d'une barre). */
export function libelleMois(mois: string): string {
  return moisCourt.format(dateDuMois(mois))
}

/** « 2026-12 » → « décembre ». */
export function nomMois(mois: string): string {
  return moisLong.format(dateDuMois(mois))
}

/** Une série du tableau de bord, prête pour `GraphiqueBarres`. */
export function serie(
  series: readonly MoisEquipe[],
  mesure: 'demandes_creees' | 'interventions_terminees' | 'volume',
): { libelle: string; valeur: number }[] {
  return series.map((m) => ({ libelle: libelleMois(m.mois), valeur: m[mesure] }))
}

/** « 127 000 F » : montant entier en F CFA, compact pour un graphique. */
const nombre = new Intl.NumberFormat('fr-FR')
// Intl sépare les milliers par une espace fine (U+202F), que la police affiche trop étroite :
// on la remplace par une espace insécable ordinaire.
const espace = (texte: string) => texte.replace(/ /g, ' ')
export const formaterF = (montant: number) => `${espace(nombre.format(montant))} F`

/** « 1,2 M F », « 127 k F » : pour les barres d'un graphique étroit. */
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })
export const formaterFCompact = (montant: number) => `${espace(compact.format(montant))} F`
