/** Aides du tableau de bord de l'équipe (logique pure, testée à part) et lecture des indicateurs. */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type Periode = 'aujourdhui' | 'semaine' | 'avant'

export const LIBELLES_PERIODE: Readonly<Record<Periode, string>> = {
  aujourdhui: 'Aujourd’hui',
  semaine: 'Cette semaine',
  avant: 'Plus tôt',
}

const JOUR = 24 * 60 * 60 * 1000

/** Abidjan est à UTC+0 toute l'année : le jour civil se lit en UTC. */
function debutDuJour(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/** Aujourd'hui, les 7 derniers jours, ou plus tôt. */
export function periode(iso: string, maintenant: Date = new Date()): Periode {
  const jour = debutDuJour(new Date(iso))
  const aujourdhui = debutDuJour(maintenant)
  if (jour >= aujourdhui) return 'aujourdhui'
  if (jour > aujourdhui - 7 * JOUR) return 'semaine'
  return 'avant'
}

/** Regroupe des éléments déjà triés (plus récents d'abord) par période, sans groupe vide. */
export function grouperParPeriode<T>(
  elements: readonly T[],
  date: (element: T) => string,
  maintenant: Date = new Date(),
): { periode: Periode; elements: T[] }[] {
  const groupes = new Map<Periode, T[]>()
  for (const element of elements) {
    const cle = periode(date(element), maintenant)
    groupes.set(cle, [...(groupes.get(cle) ?? []), element])
  }
  return (['aujourdhui', 'semaine', 'avant'] as const)
    .filter((p) => groupes.has(p))
    .map((p) => ({ periode: p, elements: groupes.get(p) ?? [] }))
}

/** « 100+ » quand la liste a atteint le plafond d'une page du back. */
export function compte(nombre: number | undefined, plafond: number): string {
  if (nombre === undefined) return '…'
  return nombre >= plafond ? `${plafond}+` : String(nombre)
}

// ---------------------------------------------------------------- Indicateurs du mois

export type Indicateur = Schema<'Indicateur'>

/** `GET /admin/indicateurs` : les dix indicateurs de réussite du mois en cours. */
export const requeteIndicateurs = queryOptions({
  queryKey: ['indicateurs'],
  queryFn: () => exiger(api.GET('/api/v1/admin/indicateurs')),
  refetchInterval: 5 * 60_000,
})

/** Des libellés courts pour les objectifs ; le libellé complet reste lu par les lecteurs d'écran. */
const LIBELLES_COURTS: Readonly<Record<string, string>> = {
  demandes_recues: 'Demandes reçues',
  acceptation_devis: 'Devis acceptés',
  clients_fideles: 'Clients fidèles',
  delai_devis: 'Délai du devis',
  delai_intervention: 'Délai d’intervention',
  sans_retour_garantie: 'Sans retour garantie',
  dossiers_en_litige: 'Litiges',
  reparateurs_actifs: 'Pros actifs',
  marge_moyenne: 'Marge moyenne',
  delai_encaissement: 'Délai d’encaissement',
}

export const libelleCourt = (indicateur: Pick<Indicateur, 'cle' | 'libelle'>) =>
  LIBELLES_COURTS[indicateur.cle] ?? indicateur.libelle

const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 })
const SUFFIXES: Readonly<Record<Indicateur['unite'], string>> = {
  nombre: '',
  pour_mille: '\u00a0%',
  minutes: '\u00a0min',
  heures: '\u00a0h',
  jours: '\u00a0j',
}

/** « 35,5 % », « 6,7 min », « 13 » : une valeur (ou une cible) dans l'unité de l'indicateur. */
export function formaterMesure(valeur: number, unite: Indicateur['unite']): string {
  const v = unite === 'pour_mille' ? valeur / 10 : valeur
  return `${decimal.format(v).replace(/\u202f/g, '\u00a0')}${SUFFIXES[unite]}`
}

const SENS_EN_MOTS: Readonly<Record<Indicateur['sens'], string>> = {
  au_moins: 'au moins',
  plus_de: 'plus de',
  au_plus: 'au plus',
  moins_de: 'moins de',
}

/** « Objectif : au moins 60 », « Objectif : moins de 30 min ». */
export const objectif = (i: Pick<Indicateur, 'cible' | 'sens' | 'unite'>) =>
  `Objectif : ${SENS_EN_MOTS[i.sens]} ${formaterMesure(i.cible, i.unite)}`

/**
 * L'écart à l'objectif, en mots : « Encore 46 », « 12 min de trop », « Atteint ». Pour un
 * pourcentage, l'écart est en points (« Encore 6,5 pts »). Sans valeur : `null`.
 */
export function ecartIndicateur(i: Pick<Indicateur, 'valeur' | 'cible' | 'sens' | 'unite' | 'atteint'>): string | null {
  if (i.valeur === null) return null
  if (i.atteint) return 'Atteint'
  const haut = i.sens === 'au_moins' || i.sens === 'plus_de'
  const ecart = Math.abs(i.cible - i.valeur)
  const mesure =
    i.unite === 'pour_mille'
      ? `${decimal.format(ecart / 10).replace(/\u202f/g, '\u00a0')}\u00a0pts`
      : formaterMesure(ecart, i.unite)
  if (haut) return ecart === 0 ? 'Encore un peu' : `Encore ${mesure}`
  return ecart === 0 ? 'Juste à la limite' : `${mesure} de trop`
}
