/**
 * « Trouver un pro » : en haut, le grand bouton du radar ; puis les pros proches (si la position
 * est connue), la recherche, les services en tuiles et la liste. Sans filtre, la liste est celle
 * de la commune détectée ; avec, elle couvre tout le pays, du plus proche au plus loin.
 * Sur ordinateur, la carte intégrée reste à côté de la liste.
 */
import { ArrowRight, MapPinLine, Plus, X } from '@phosphor-icons/react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { type FiltresAnnuaire, type PrestataireResume, requeteAnnuaire, requeteAutour } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { FeuilleCommunes } from '@/composants/carte/FeuilleCommunes'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune, useCommuneProche } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { CartePrestataire } from './CartePrestataire'
import { CartePros } from './CartePros'
import { CarteProche } from './CarteProche'
import { ChoixService } from './ChoixService'
import { PhotoPrestataire } from './PhotoPrestataire'
import { DisqueRadar } from './radar/DisqueRadar'
import { GRAND_ECRAN, useMedia } from './requeteMedia'
import { SqueletteCartes, SqueletteProches } from './Squelettes'

/**
 * L'entrée du radar : un bloc au dégradé de la marque, un petit radar qui émet, et une flèche.
 * Un toucher lance la recherche.
 */
function EntreeRadar({
  metier,
  lieu,
  autour,
  visages,
}: {
  metier: FiltresAnnuaire['metier']
  lieu: string | null
  /** Pros à moins de 5 km, si la position est connue. */
  autour: number | null
  /** Les plus proches, en visages superposés (sur grand écran). */
  visages: readonly PrestataireResume[]
}) {
  return (
    <Link
      to="/client/prestataires/radar"
      search={metier ? { metier } : {}}
      className="group relative isolate flex items-center gap-4 overflow-hidden rounded-[26px] bg-marque p-3.5 pr-4 text-white shadow-rouge transition-transform duration-200 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:gap-5 sm:p-4 sm:pr-6"
    >
      {/* Des ondes qui partent du petit radar et traversent le bloc. */}
      <span
        aria-hidden
        className="absolute inset-0 -z-10 bg-[repeating-radial-gradient(circle_at_58px_50%,transparent_0_26px,rgb(255_255_255/0.07)_26px_27px)] sm:bg-[repeating-radial-gradient(circle_at_66px_50%,transparent_0_26px,rgb(255_255_255/0.07)_26px_27px)]"
      />
      <span className="grid size-[88px] shrink-0 place-items-center rounded-full bg-white/12 ring-1 ring-white/25 ring-inset sm:size-[100px]">
        <DisqueRadar mini />
      </span>
      <span className="min-w-0 flex-1">
        {lieu && (
          <span className="mb-0.5 flex items-center gap-1 text-[13px] font-semibold text-white/85">
            <MapPinLine className="size-4 shrink-0" weight="fill" aria-hidden />
            <span className="truncate">{lieu}</span>
          </span>
        )}
        <span className="block text-[20px] leading-tight font-bold tracking-tight sm:text-[22px]">
          Chercher près de moi
        </span>
        <span className="mt-0.5 block text-[14px] text-white/85">
          {autour ? `${autour} pro${autour > 1 ? 's' : ''} à moins de 5 km` : 'Les pros autour de vous'}
        </span>
      </span>
      {visages.length > 0 && (
        <span aria-hidden className="hidden shrink-0 items-center sm:flex">
          {visages.map((p, i) => (
            <PhotoPrestataire
              key={p.id}
              prestataire={p}
              className={cn('size-11 text-sm ring-[3px] ring-white/90', i > 0 && '-ml-3')}
            />
          ))}
        </span>
      )}
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-primary shadow-[0_8px_20px_-8px_rgb(60_0_0/0.6)] transition-transform duration-200 group-hover:translate-x-0.5">
        <ArrowRight className="size-5" weight="bold" aria-hidden />
      </span>
    </Link>
  )
}

const AUCUN: readonly PrestataireResume[] = []

export function AnnuairePrestataires({
  filtres,
  surFiltres,
}: {
  filtres: FiltresAnnuaire
  surFiltres: (filtres: FiltresAnnuaire) => void
}) {
  const { point } = usePosition({ auto: true })
  const ici = useCommuneProche(point?.latitude, point?.longitude)
  const grand = useMedia(GRAND_ECRAN)
  const [feuille, setFeuille] = useState(false)
  const [survole, setSurvole] = useState<string | null>(null)
  const [choisi, setChoisi] = useState<string | null>(null)

  const actifs = Boolean(filtres.q || filtres.metier || filtres.commune)
  // Sans filtre, on montre d'abord la commune où l'on est.
  const communeIci = !actifs && !filtres.partout && ici.dansLePays !== false ? ici.commune : null
  const { data, isPending, isError, error, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery(
    requeteAnnuaire({ ...filtres, commune: filtres.commune ?? communeIci ?? undefined }, point),
  )
  const prestataires = useMemo(() => data?.pages.flat() ?? [], [data])
  const { data: proches = AUCUN, isPending: prochesEnAttente } = useQuery({
    ...requeteAutour(point ?? { latitude: 0, longitude: 0 }, { limite: 10 }),
    enabled: Boolean(point) && !actifs,
  })
  const aMoinsDe5Km = proches.filter((p) => (p.distance_km ?? 99) <= 5).length
  const changer = (suite: Partial<FiltresAnnuaire>) => surFiltres({ ...filtres, ...suite })

  const titreListe = communeIci
    ? 'Dans votre commune'
    : filtres.metier
      ? METIERS[filtres.metier]
      : actifs
        ? 'Résultats'
        : 'Tous les pros'

  return (
    <section className="space-y-6">
      <GrandTitre retour={{ to: '/client', libelle: 'Accueil' }} titre="Trouver un pro" />
      <EntreeRadar
        metier={filtres.metier}
        lieu={point ? ici.libelle : null}
        autour={point && !actifs && aMoinsDe5Km > 0 ? aMoinsDe5Km : null}
        visages={actifs ? AUCUN : proches.slice(0, 4)}
      />

      {!actifs && point && prochesEnAttente && <SqueletteProches />}
      {!actifs && proches.length > 0 && (
        <section className="space-y-3" aria-labelledby="titre-proches">
          <h2 id="titre-proches" className="text-xl font-bold">
            Pros près de vous
          </h2>
          <ul className="echelon -mx-4 flex snap-x scroll-px-4 gap-3 defile-x px-4 pt-1 pb-3 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:px-1">
            {proches.map((p) => (
              <CarteProche key={p.id} prestataire={p} />
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <BarreRecherche
            value={filtres.q ?? ''}
            onChange={(q) => changer({ q: q.trim() ? q : undefined })}
            delai={250}
            placeholder="Nom, savoir-faire…"
            libelle="Rechercher un prestataire"
            className="flex-1"
          />
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => setFeuille(true)}
              className={cn(variantesBouton({ variante: 'contour' }), 'min-w-0 flex-1')}
            >
              <MapPinLine className="size-5 text-primary" weight="fill" aria-hidden />
              <span className="truncate">
                {filtres.commune ? libelleCommune(filtres.commune) : 'Choisir une ville'}
              </span>
            </button>
            {filtres.commune && (
              <button
                type="button"
                onClick={() => changer({ commune: undefined })}
                aria-label="Toutes les villes"
                className={cn(variantesBouton({ variante: 'contour' }), 'size-12 px-0')}
              >
                <X className="size-4" weight="bold" aria-hidden />
              </button>
            )}
          </span>
        </div>
        <ChoixService choisi={filtres.metier} surChoix={(metier) => changer({ metier })} />
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-xl font-bold">{titreListe}</h2>
              {communeIci && <p className="text-sm text-muted-foreground">{libelleCommune(communeIci)}</p>}
            </div>
            {communeIci && (
              <button
                type="button"
                onClick={() => changer({ partout: true })}
                className="flex h-11 shrink-0 items-center text-[15px] font-semibold text-primary"
              >
                Tout voir
              </button>
            )}
          </div>

          {isPending && <SqueletteCartes nombre={4} className="sm:grid-cols-2 lg:grid-cols-1" />}
          {isError && !data && (
            <div className="space-y-3">
              <Alerte>{messageErreur(error)}</Alerte>
              <Bouton variante="contour" onClick={() => void refetch()}>
                Réessayer
              </Bouton>
            </div>
          )}

          {data && prestataires.length === 0 && (
            <EtatVide
              mascotte
              titre="Pas encore de pro ici"
              texte="Cherchez partout, ou dites ce qu’il vous faut : on trouve pour vous."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {(actifs || communeIci) && (
                    <Bouton variante="contour" onClick={() => surFiltres({ partout: true })}>
                      Voir tous les pros
                    </Bouton>
                  )}
                  <Link
                    to="/client/demandes/nouvelle"
                    search={{
                      ...(filtres.metier ? { categorie: filtres.metier } : {}),
                      ...(filtres.q ? { description: filtres.q.trim() } : {}),
                    }}
                    className={variantesBouton()}
                  >
                    <Plus className="size-4" weight="bold" aria-hidden /> Exposer un besoin
                  </Link>
                </div>
              }
            />
          )}

          {prestataires.length > 0 && (
            <>
              <ul className="echelon grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {prestataires.map((p) => (
                  <CartePrestataire
                    key={p.id}
                    prestataire={p}
                    metier={filtres.metier}
                    actif={grand && p.id === choisi}
                    surSurvol={setSurvole}
                  />
                ))}
              </ul>
              {hasNextPage && (
                <div className="flex justify-center pt-1">
                  <Bouton variante="contour" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
                    {isFetchingNextPage ? 'Chargement…' : 'Voir plus'}
                  </Bouton>
                </div>
              )}
            </>
          )}
        </div>

        {grand && (
          <CartePros
            pros={prestataires}
            vous={point}
            metier={filtres.metier}
            survole={survole}
            choisi={choisi}
            surChoix={setChoisi}
            className="sticky top-6 h-[calc(100dvh-3rem)] max-h-[640px]"
          />
        )}
      </div>

      <FeuilleCommunes
        titre="Choisir une ville"
        ouverte={feuille}
        surFermeture={() => setFeuille(false)}
        choisie={filtres.commune}
        surChoix={(commune) => changer({ commune })}
      />
    </section>
  )
}
