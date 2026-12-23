/**
 * La traçabilité, réservée à l'administrateur : chaque mouvement d'argent, leur résumé (jours et
 * bougies par semaine), le journal des actions et la santé de l'API.
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'

import { pageServeur, TAILLE_PAGE } from '@/api/administration'
import { api, exiger } from '@/api/client'
import type { Schema } from '@/api/types'

export type Transaction = Schema<'TransactionLue'>
export type ResumeArgent = Schema<'ResumeArgent'>
export type Bougie = Schema<'Bougie'>
export type JourArgent = Schema<'JourArgent'>
export type EntreeJournal = Schema<'EntreeJournal'>
export type Sante = Schema<'Sante'>

const CLE = ['tracabilite'] as const

export type FiltresTransactions = {
  sens?: Schema<'app__modules__paiements__models__Sens'> | undefined
  moyen?: Schema<'Moyen'> | undefined
}

export const requeteTransactions = (filtres: FiltresTransactions, page: number) =>
  queryOptions({
    queryKey: [...CLE, 'transactions', filtres, page],
    queryFn: async () =>
      pageServeur(
        await exiger(
          api.GET('/api/v1/admin/transactions', {
            params: {
              query: { ...filtres, limite: TAILLE_PAGE + 1, decalage: (page - 1) * TAILLE_PAGE },
            },
          }),
        ),
      ),
    placeholderData: keepPreviousData,
  })

/** Le résumé des `jours` derniers jours (aujourd'hui compris). */
export const requeteResumeArgent = (jours: number) =>
  queryOptions({
    queryKey: [...CLE, 'resume', jours],
    queryFn: () => {
      const fin = new Date()
      const debut = new Date(fin.getTime() - (jours - 1) * 86_400_000)
      const jour = (d: Date) => d.toISOString().slice(0, 10)
      return exiger(
        api.GET('/api/v1/admin/transactions/resume', {
          params: { query: { depuis: jour(debut), jusqu_au: jour(fin) } },
        }),
      )
    },
    placeholderData: keepPreviousData,
  })

export const requeteJournal = infiniteQueryOptions({
  queryKey: [...CLE, 'journal'],
  queryFn: ({ pageParam }) =>
    exiger(api.GET('/api/v1/admin/journal', { params: { query: { limite: 40, avant: pageParam ?? undefined } } })),
  initialPageParam: null as string | null,
  getNextPageParam: (page) => page.suivant ?? undefined,
  refetchInterval: 60_000,
})

export const requeteSante = queryOptions({
  queryKey: [...CLE, 'sante'],
  queryFn: () => exiger(api.GET('/api/v1/admin/sante')),
  refetchInterval: 15_000,
})
