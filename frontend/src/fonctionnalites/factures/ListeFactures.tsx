/**
 * La liste des factures : toutes pour l'équipe, celles de son entreprise pour le client.
 * En haut, ce qui reste à encaisser ; puis recherche, filtre (à payer, en retard, payées) et
 * les factures regroupées par mois, paginées. Filtres et page vivent dans l'adresse.
 */
import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CaretRight, Receipt } from '@phosphor-icons/react'
import { useEffect } from 'react'

import { messageErreur } from '@/api/erreurs'
import { type Facture, requeteFactures, STATUTS_FACTURE } from '@/api/factures'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { TuileIcone } from '@/composants/TuileIcone'
import type { Teinte } from '@/composants/teintes'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { pageAdresse, usePagination } from '@/composants/ui/paginer'
import { ZonePaginee } from '@/composants/ui/pagination'
import { Pastille } from '@/composants/ui/pastille'
import { GroupeMois, Montant } from '@/fonctionnalites/finances/elements'
import { grouperParMois } from '@/fonctionnalites/finances/periodes'
import { cn } from '@/lib/utils'

import {
  compter,
  FILTRES_FACTURES,
  type FiltreFactures,
  filtrerFactures,
  type RechercheFactures,
  resteTotal,
} from './facture'

type Espace = 'client' | 'equipe'

const TEINTES: Readonly<Record<Facture['statut'], Teinte>> = { emise: 'orange', en_retard: 'rouge', payee: 'vert' }

function LigneFacture({ facture, espace }: { facture: Facture; espace: Espace }) {
  const { libelle, ton } = STATUTS_FACTURE[facture.statut]
  const lien =
    espace === 'client'
      ? ({ to: '/client/factures/$demandeId', params: { demandeId: facture.demande_id } } as const)
      : ({ to: '/equipe/factures/$demandeId', params: { demandeId: facture.demande_id } } as const)
  return (
    <li>
      <Link
        {...lien}
        className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:px-5"
      >
        <TuileIcone icone={Receipt} teinte={TEINTES[facture.statut]} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold tabular-nums">{facture.numero}</span>
          <span className="block truncate text-[13px] text-muted-foreground">
            {espace === 'equipe' ? `${facture.client_nom} · ` : ''}
            {facture.reference}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <Montant valeur={facture.montant} className="text-[15px]" />
          <Pastille ton={ton}>{libelle}</Pastille>
        </span>
        <CaretRight
          className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </li>
  )
}

function Filtres({
  actif,
  factures,
  surChoix,
}: {
  actif: FiltreFactures
  factures: readonly Facture[]
  surChoix: (filtre: FiltreFactures) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Statut"
      className="flex gap-1 rounded-full bg-muted p-1 lg:grid lg:grid-cols-2 lg:rounded-[22px]"
    >
      {(Object.keys(FILTRES_FACTURES) as FiltreFactures[]).map((f) => (
        <button
          key={f}
          type="button"
          role="tab"
          aria-selected={actif === f}
          onClick={() => surChoix(f)}
          className={cn(
            'flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            actif === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="truncate">{FILTRES_FACTURES[f]}</span>
          <span className="hidden text-xs tabular-nums opacity-60 sm:inline">{compter(factures, f)}</span>
        </button>
      ))}
    </div>
  )
}

export function ListeFactures({
  espace,
  recherche,
  surRecherche,
}: {
  espace: Espace
  recherche: RechercheFactures
  surRecherche: (recherche: RechercheFactures) => void
}) {
  const { data, isPending, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(requeteFactures)
  // Le serveur rend 100 factures à la fois : on lit la suite tout de suite, la liste est filtrée ici.
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const factures = data?.pages.flat() ?? []
  const filtre: FiltreFactures = recherche.filtre ?? 'toutes'
  const resultats = filtrerFactures(factures, filtre, recherche.q ?? '')
  const { tranche, mode } = usePagination(resultats, recherche.page)
  const groupes = grouperParMois(
    tranche.elements,
    (f) => f.emise_le,
    (f) => f.montant,
  )
  const changer = (suite: RechercheFactures) => surRecherche({ ...recherche, page: undefined, ...suite })
  const aEncaisser = resteTotal(factures)
  const enRetard = compter(factures, 'en_retard')

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <GrandTitre
        titre="Factures"
        retour={espace === 'client' ? { to: '/client', libelle: 'Accueil' } : { to: '/equipe', libelle: 'Accueil' }}
      />
      {isPending && <Chargement lignes={6} />}
      {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

      {data && factures.length === 0 && (
        <EtatVide
          icone={Receipt}
          titre="Aucune facture pour l’instant."
          texte={
            espace === 'client'
              ? 'Elles arrivent ici après la validation des travaux.'
              : 'Générez-les depuis le dossier d’une demande validée.'
          }
        />
      )}

      {factures.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <aside className="space-y-3 lg:sticky lg:top-6 lg:col-span-4">
            <Carte className="space-y-1.5 bg-encre text-white">
              <p className="text-sm font-semibold text-white/75">
                {espace === 'client' ? 'Reste à payer' : 'Reste à encaisser'}
              </p>
              <Montant valeur={aEncaisser} className="block text-[34px] leading-tight" />
              <p className="text-sm text-white/75">
                {factures.length} facture{factures.length > 1 ? 's' : ''}
                {enRetard > 0 && (
                  <>
                    {' · '}
                    <span className="font-semibold text-[#ff9a8f]">{enRetard} en retard</span>
                  </>
                )}
              </p>
            </Carte>
            <BarreRecherche
              value={recherche.q ?? ''}
              onChange={(q) => changer({ q: q.trim() ? q : undefined })}
              delai={250}
              placeholder={espace === 'client' ? 'Numéro, demande…' : 'Numéro, client, demande…'}
            />
            <Filtres
              actif={filtre}
              factures={factures}
              surChoix={(f) => changer({ filtre: f === 'toutes' ? undefined : f })}
            />
          </aside>

          <div className="min-w-0 lg:col-span-8">
            {resultats.length === 0 ? (
              <EtatVide
                illustration="magnifying-glass-tilted-left"
                titre="Aucune facture ne correspond."
                action={
                  <Bouton variante="contour" onClick={() => surRecherche({})}>
                    Effacer les filtres
                  </Bouton>
                }
              />
            ) : (
              <ZonePaginee
                tranche={tranche}
                mode={mode}
                nom="factures"
                chargement={isFetchingNextPage}
                surPage={(page) => surRecherche({ ...recherche, page: pageAdresse(page) })}
              >
                <div className="space-y-6">
                  {groupes.map((groupe) => (
                    <GroupeMois key={groupe.cle} titre={groupe.titre} total={groupe.total}>
                      {groupe.elements.map((f) => (
                        <LigneFacture key={f.id} facture={f} espace={espace} />
                      ))}
                    </GroupeMois>
                  ))}
                </div>
              </ZonePaginee>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
