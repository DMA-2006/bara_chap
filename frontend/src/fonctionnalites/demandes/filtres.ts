/**
 * Filtres de « Mes demandes » : texte libre, avancement et service. Ils vivent dans l'adresse
 * (`?q=fuite&etat=toutes&service=plomberie&page=2`) pour survivre au retour arrière.
 */
import { type Demande, type Metier, METIERS } from '@/api/demandes'
import { lirePage } from '@/composants/ui/paginer'
import { COMMUNES } from '@/lib/validation'

import { estEnCours } from './suivi'

export const ETATS = { en_cours: 'En cours', terminees: 'Terminées', toutes: 'Toutes' } as const
export type Etat = keyof typeof ETATS

export type FiltresDemandes = {
  q?: string | undefined
  etat?: Etat | undefined
  service?: Metier | undefined
  page?: number | undefined
}

/** Lit les paramètres de l'adresse ; ce qui est inconnu est ignoré. `etat` vaut « en_cours » par défaut. */
export function lireFiltres(search: Record<string, unknown>): FiltresDemandes {
  const filtres: FiltresDemandes = {}
  if (typeof search.q === 'string' && search.q.trim()) filtres.q = search.q.slice(0, 100)
  if (typeof search.etat === 'string' && search.etat in ETATS && search.etat !== 'en_cours') {
    filtres.etat = search.etat as Etat
  }
  if (typeof search.service === 'string' && search.service in METIERS) filtres.service = search.service as Metier
  const page = lirePage(search.page)
  if (page) filtres.page = page
  return filtres
}

/** Minuscules sans accents, pour comparer « electricite » et « Électricité ». */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

const texteDe = (d: Demande) =>
  normaliser([d.description, METIERS[d.categorie], COMMUNES[d.commune], d.reference].join(' '))

export function correspondEtat(demande: Demande, etat: Etat): boolean {
  return etat === 'toutes' ? true : etat === 'en_cours' ? estEnCours(demande) : !estEnCours(demande)
}

/** Chaque mot cherché doit apparaître (description, service, ville, numéro) ; les plus récentes d'abord. */
export function filtrerDemandes(demandes: readonly Demande[], { q, etat = 'en_cours', service }: FiltresDemandes) {
  const mots = normaliser(q ?? '')
    .split(/\s+/)
    .filter(Boolean)
  return demandes
    .filter((d) => correspondEtat(d, etat))
    .filter((d) => !service || d.categorie === service)
    .filter((d) => {
      if (mots.length === 0) return true
      const texte = texteDe(d)
      return mots.every((mot) => texte.includes(mot))
    })
    .sort((a, b) => b.cree_le.localeCompare(a.cree_le))
}

export const filtresActifs = ({ q, etat, service }: FiltresDemandes) =>
  Boolean(q) || (etat !== undefined && etat !== 'en_cours') || Boolean(service)
