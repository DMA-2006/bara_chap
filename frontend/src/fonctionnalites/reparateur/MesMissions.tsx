/**
 * Toutes les missions du prestataire, en liste : recherche, filtre par étape et pagination.
 * Filtres et page vivent dans l'adresse (voir `adresse-listes.ts`).
 */
import { useQuery } from '@tanstack/react-query'

import { messageErreur } from '@/api/erreurs'
import { requeteMissions } from '@/api/reparateur'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ListeCarte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { pageAdresse, usePagination } from '@/composants/ui/paginer'
import { ZonePaginee } from '@/composants/ui/pagination'
import { cn } from '@/lib/utils'

import { FILTRES_MISSIONS, type FiltreMissions, filtrerMissions } from './activite'
import type { RechercheMissions } from './adresse-listes'
import { LigneMission } from './Lignes'
import { PleineLargeur } from './PleineLargeur'

export function MesMissions({
  recherche,
  surRecherche,
}: {
  recherche: RechercheMissions
  surRecherche: (recherche: RechercheMissions) => void
}) {
  const { data, isPending, error } = useQuery(requeteMissions)
  const missions = data ?? []
  const nombre = (f: FiltreMissions) => filtrerMissions(missions, f, '').length
  // Par défaut « À faire », sauf s'il n'y a rien à faire : alors tout.
  const filtre = recherche.filtre ?? (nombre('actives') > 0 ? 'actives' : 'toutes')
  const texte = recherche.q ?? ''
  const resultats = filtrerMissions(missions, filtre, texte)
  const { tranche, mode } = usePagination(resultats, recherche.page)
  // Changer un filtre ramène à la première page.
  const changer = (suite: RechercheMissions) => surRecherche({ ...recherche, page: undefined, ...suite })
  const effacer = () => surRecherche({ filtre: 'toutes' })

  return (
    <PleineLargeur className="space-y-6">
      <EnTetePage titre="Mes missions" retour={{ to: '/reparateur', libelle: 'Accueil' }} />
      {isPending && <Chargement lignes={6} />}
      {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

      {data && missions.length === 0 && (
        <EtatVide
          illustration="hammer-and-wrench"
          titre="Aucune mission pour l’instant."
          texte="Dès que BARA’CHAP vous confie un chantier, il apparaît ici."
        />
      )}

      {missions.length > 0 && (
        <>
          <div className="space-y-3">
            <BarreRecherche
              value={texte}
              onChange={(q) => changer({ q: q.trim() ? q : undefined })}
              delai={250}
              placeholder="Référence, client, commune…"
            />
            <div role="tablist" aria-label="Étape" className="flex gap-1 rounded-full bg-muted p-1">
              {(Object.keys(FILTRES_MISSIONS) as FiltreMissions[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filtre === f}
                  onClick={() => changer({ filtre: f })}
                  className={cn(
                    'flex h-10 min-w-0 flex-1 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    filtre === f ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="truncate">{FILTRES_MISSIONS[f]}</span>
                  <span className="text-xs tabular-nums opacity-60">{nombre(f)}</span>
                </button>
              ))}
            </div>
          </div>

          {resultats.length === 0 ? (
            <EtatVide
              illustration="magnifying-glass-tilted-left"
              titre="Aucune mission ne correspond."
              action={
                <Bouton variante="contour" onClick={effacer}>
                  Effacer les filtres
                </Bouton>
              }
            />
          ) : (
            <ZonePaginee
              tranche={tranche}
              mode={mode}
              nom="missions"
              surPage={(page) => changer({ page: pageAdresse(page) })}
            >
              <ListeCarte>
                {tranche.elements.map((mission) => (
                  <LigneMission key={mission.id} mission={mission} />
                ))}
              </ListeCarte>
            </ZonePaginee>
          )}
        </>
      )}
    </PleineLargeur>
  )
}
