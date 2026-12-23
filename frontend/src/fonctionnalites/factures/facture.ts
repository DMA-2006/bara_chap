/** Factures : dates, filtres de la liste (dans l'adresse) et totaux. */
import type { Facture, StatutFacture } from '@/api/factures'
import { lirePage } from '@/composants/ui/paginer'
import { normaliser } from '@/fonctionnalites/demandes/filtres'

const dateLongue = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Africa/Abidjan',
})

/** « 15 décembre 2026 » */
export const formaterDateLongue = (iso: string): string => dateLongue.format(new Date(iso))

/** Le nom du fichier PDF proposé par le navigateur (titre du document pendant l'impression). */
export const nomFichier = (facture: Pick<Facture, 'numero' | 'client_nom'>): string =>
  `Facture ${facture.numero} - ${facture.client_nom}`.replace(/[\\/:*?"<>|]/g, ' ')

// ---------------------------------------------------------------- Liste

export const FILTRES_FACTURES = {
  toutes: 'Toutes',
  a_payer: 'À payer',
  en_retard: 'En retard',
  payees: 'Payées',
} as const
export type FiltreFactures = keyof typeof FILTRES_FACTURES

export type RechercheFactures = { q?: string; filtre?: Exclude<FiltreFactures, 'toutes'>; page?: number }

export function lireRechercheFactures(adresse: Record<string, unknown>): RechercheFactures {
  const recherche: RechercheFactures = {}
  if (typeof adresse.q === 'string' && adresse.q.trim()) recherche.q = adresse.q.slice(0, 100)
  if (typeof adresse.filtre === 'string' && adresse.filtre in FILTRES_FACTURES && adresse.filtre !== 'toutes') {
    recherche.filtre = adresse.filtre as Exclude<FiltreFactures, 'toutes'>
  }
  const page = lirePage(adresse.page)
  if (page) recherche.page = page
  return recherche
}

const DANS_FILTRE: Readonly<Record<FiltreFactures, ReadonlySet<StatutFacture>>> = {
  toutes: new Set(['emise', 'en_retard', 'payee']),
  // « À payer » compte aussi celles en retard : tout ce qui n'est pas réglé.
  a_payer: new Set(['emise', 'en_retard']),
  en_retard: new Set(['en_retard']),
  payees: new Set(['payee']),
}

export function filtrerFactures(factures: readonly Facture[], filtre: FiltreFactures, texte: string): Facture[] {
  const mots = normaliser(texte).split(/\s+/).filter(Boolean)
  return factures.filter((f) => {
    if (!DANS_FILTRE[filtre].has(f.statut)) return false
    const cherchable = normaliser(`${f.numero} ${f.reference} ${f.client_nom}`)
    return mots.every((mot) => cherchable.includes(mot))
  })
}

export const compter = (factures: readonly Facture[], filtre: FiltreFactures): number =>
  filtrerFactures(factures, filtre, '').length

/** Ce qui reste à encaisser sur des factures non réglées. */
export const resteTotal = (factures: readonly Facture[]): number =>
  factures.filter((f) => f.statut !== 'payee').reduce((somme, f) => somme + f.reste_a_payer, 0)
