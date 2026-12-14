/**
 * Opportunités : les besoins publiés qui correspondent aux services et aux zones du
 * prestataire (sans client, adresse ni contact). Il peut dire « Je suis intéressé » ; l'équipe
 * BARA'CHAP voit cet intérêt dans le dossier de la demande et le consulte si besoin.
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type Opportunite = Schema<'Opportunite'>

export const CLE_OPPORTUNITES = ['opportunites'] as const

/** Tout le fil (100 au plus) : la recherche et les filtres se font sur le téléphone. */
export const requeteOpportunites = queryOptions({
  queryKey: CLE_OPPORTUNITES,
  queryFn: () => exiger(api.GET('/api/v1/moi/opportunites', { params: { query: { limite: 100 } } })),
  refetchInterval: 120_000,
})

export function signalerInteret(demandeId: string) {
  return exiger(
    api.POST('/api/v1/moi/opportunites/{demande_id}/interet', { params: { path: { demande_id: demandeId } } }),
  )
}

export function retirerInteret(demandeId: string) {
  return exiger(
    api.DELETE('/api/v1/moi/opportunites/{demande_id}/interet', { params: { path: { demande_id: demandeId } } }),
  )
}
