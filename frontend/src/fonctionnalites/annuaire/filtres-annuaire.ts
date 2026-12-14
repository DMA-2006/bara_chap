/** Filtres de l'annuaire, gardés dans l'adresse : `?q=groupe&metier=plomberie&commune=cocody&partout=true`. */
import type { FiltresAnnuaire } from '@/api/annuaire'
import { type Metier, METIERS } from '@/api/demandes'
import type { Commune } from '@/api/types'
import { COMMUNES } from '@/lib/validation'

export function lireFiltresAnnuaire(search: Record<string, unknown>): FiltresAnnuaire {
  const filtres: FiltresAnnuaire = {}
  if (typeof search.q === 'string' && search.q.trim()) filtres.q = search.q.slice(0, 100)
  if (typeof search.metier === 'string' && search.metier in METIERS) filtres.metier = search.metier as Metier
  if (typeof search.commune === 'string' && search.commune in COMMUNES) filtres.commune = search.commune as Commune
  if (search.partout === true || search.partout === 'true' || search.partout === 1) filtres.partout = true
  return filtres
}
