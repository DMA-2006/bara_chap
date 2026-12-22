/** Qui a fait quoi, et quand : statuts, paiements, annulations et retenues, du plus récent au plus ancien. */
import { ArrowsClockwise, CurrencyCircleDollar, Prohibit, Scissors, type Icon } from '@phosphor-icons/react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { messageErreur } from '@/api/erreurs'
import { requeteJournal, type EntreeJournal } from '@/api/tracabilite'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { phraseEntree } from './phrases'

const RETOUR = { to: '/equipe/administration', libelle: 'Administration' } as const

const ICONES: Record<EntreeJournal['genre'], { icone: Icon; fond: string }> = {
  statut: { icone: ArrowsClockwise, fond: 'bg-muted text-foreground' },
  paiement: { icone: CurrencyCircleDollar, fond: 'bg-succes/12 text-succes-fonce' },
  annulation_paiement: { icone: Prohibit, fond: 'bg-destructive/10 text-erreur-fonce' },
  retenue: { icone: Scissors, fond: 'bg-attention/15 text-attention-fonce' },
}

export function Journal() {
  const { data, isPending, isError, error, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery(requeteJournal)
  const entrees = data?.pages.flatMap((p) => p.entrees) ?? []
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <EnTetePage
        titre="Journal des actions"
        sousTitre="Qui a fait quoi, et quand. Rien ne s’efface."
        retour={RETOUR}
      />
      {isPending ? (
        <Chargement lignes={6} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : entrees.length === 0 ? (
        <EtatVide icone={ArrowsClockwise} titre="Rien pour l’instant" texte="Les actions apparaîtront ici." />
      ) : (
        <>
          <ol className="relative space-y-1 before:absolute before:inset-y-3 before:left-5 before:w-px before:bg-border">
            {entrees.map((e, i) => (
              <li key={`${e.quand}-${e.genre}-${i}`}>
                <LigneJournal entree={e} />
              </li>
            ))}
          </ol>
          {hasNextPage && (
            <Bouton
              variante="contour"
              className="w-full"
              disabled={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              {isFetchingNextPage ? 'Chargement…' : 'Voir plus ancien'}
            </Bouton>
          )}
        </>
      )}
    </div>
  )
}

function LigneJournal({ entree: e }: { entree: EntreeJournal }) {
  const { icone: Icone, fond } = ICONES[e.genre]
  return (
    <div className="relative flex gap-3 rounded-2xl px-0 py-2.5">
      <span
        aria-hidden
        className={cn('z-10 grid size-10 shrink-0 place-items-center rounded-full ring-4 ring-background', fond)}
      >
        <Icone className="size-5" weight="bold" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-medium leading-snug">{phraseEntree(e)}</p>
        {e.motif && <p className="text-sm text-muted-foreground">« {e.motif} »</p>}
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formaterDateHeure(e.quand)} · {e.auteur_nom ?? 'La plateforme'} ·{' '}
          <Link
            to="/equipe/demandes/$demandeId"
            params={{ demandeId: e.demande_id }}
            className="font-mono underline-offset-2 hover:underline"
          >
            {e.demande_reference}
          </Link>
        </p>
      </div>
    </div>
  )
}
