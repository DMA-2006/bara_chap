/**
 * « Trouver un pro » : en haut, le grand bouton du radar ; puis les pros proches (si la position
 * est connue), la recherche, les services en tuiles et la liste. Sans filtre, la liste est celle
 * de la commune détectée ; avec, elle couvre tout le pays, du plus proche au plus loin.
 * Sur ordinateur, la carte intégrée reste à côté de la liste.
 */
import { Broadcast, MapPinLine, Plus, X } from '@phosphor-icons/react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo, useState } from 'react'

import { type FiltresAnnuaire, type PrestataireResume, requeteAnnuaire, requeteAutour } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { FeuilleCommunes } from '@/composants/carte/FeuilleCommunes'
import { CENTRE_PAR_DEFAUT } from '@/composants/carte/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import type { PointGeo } from '@/lib/geo/distance'
import { libelleCommune, useCommuneProche } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { CartePrestataire } from './CartePrestataire'
import { CartePros } from './CartePros'
import { CarteProche } from './CarteProche'
import { ChoixService } from './ChoixService'
import { CarteRadar } from './radar/CarteRadar'
import { GRAND_ECRAN, useMedia } from './requeteMedia'

/** L'aperçu du radar : la vraie carte de mon quartier, balayée ; un toucher lance la recherche. */
function BoutonRadar({
  metier,
  point,
  lieu,
  pros,
}: {
  metier: FiltresAnnuaire['metier']
  point: PointGeo | null
  lieu: string | null
  pros: readonly PrestataireResume[]
}) {
  return (
    <Link
      to="/client/prestataires/radar"
      search={metier ? { metier } : {}}
      className="block overflow-hidden rounded-3xl bg-card shadow-carte transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <CarteRadar
        centre={point ?? CENTRE_PAR_DEFAUT}
        rayon_km={5}
        pros={pros}
        metier={metier}
        vol_s={0}
        className="h-60 sm:h-72"
      />
      <span className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <span>
          <span className="block text-xl font-bold tracking-tight">Chercher autour de moi</span>
          <span className="block text-[15px] text-muted-foreground">
            {point && lieu ? `Vous êtes à ${lieu}` : 'Les pros les plus proches, sur la carte'}
          </span>
        </span>
        <span className={variantesBouton({ variante: 'marque', taille: 'grande' })}>
          <Broadcast className="size-5" weight="bold" aria-hidden /> Lancer la recherche
        </span>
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
  const { data: proches = AUCUN } = useQuery({
    ...requeteAutour(point ?? { latitude: 0, longitude: 0 }, { limite: 10 }),
    enabled: Boolean(point) && !actifs,
  })
  // Seulement ceux que le cercle de 5 km contient.
  const prochesSurCarte = useMemo(() => proches.filter((p) => (p.distance_km ?? 99) <= 5), [proches])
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
      <BoutonRadar metier={filtres.metier} point={point} lieu={ici.libelle} pros={actifs ? AUCUN : prochesSurCarte} />

      {!actifs && proches.length > 0 && (
        <section className="space-y-3" aria-labelledby="titre-proches">
          <h2 id="titre-proches" className="text-xl font-bold">
            Pros près de vous
          </h2>
          <ul className="echelon -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:px-1">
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

          {isPending && <Chargement lignes={4} />}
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
