/**
 * Le radar en plein écran. Au toucher de « Chercher près de moi », il émet tout de suite :
 * salves d'ondes, anneaux qui clignotent, faisceau, signaux. Dès que l'API répond, les pros
 * s'allument un par un à leur place réelle autour de « Vous » et le compteur monte (voir
 * `chronologie`). La recherche finie, le radar s'apaise et reste là : « Voir les N pros » fait
 * monter la liste du bas (`surFin(rayon)`, puis `sortie` : l'animation de passage, puis
 * `surSortie`).
 *
 * GPS refusé ou muet : on choisit sa commune. C'est un <dialog> modal : le focus reste dedans,
 * Échap revient à l'annuaire.
 */
import { ArrowClockwise, ArrowRight, MapPinLine, SpeakerHigh, SpeakerSlash, X } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import { type PrestataireResume, requeteAutour } from '@/api/annuaire'
import { type Metier, METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { FeuilleCommunes } from '@/composants/carte/FeuilleCommunes'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import type { PointGeo } from '@/lib/geo/distance'
import { useCommuneProche } from '@/lib/geo/useCommuneProche'
import { definirPosition, type EtatPosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { PhotoPrestataire } from '../PhotoPrestataire'
import { distancePrestataire } from '../presentation'
import { MOUVEMENT_REDUIT, useMedia } from '../requeteMedia'
import { chronologie } from './chronologie'
import { DisqueRadar } from './DisqueRadar'
import { echelleRadar, formaterEchelle, placerPros, type Rayon, rayonFinal, rayonKm } from './placement'
import { blip, reglerSon, sonActif, vibrer } from './son'

/** Le centre de la requête tant qu'on ne connaît pas la position (requête alors désactivée). */
const NULLE_PART = { latitude: 0, longitude: 0 }
/** La durée de l'animation de passage à la liste (`.radar-feuille`). */
const SORTIE_MS = 460

const AUCUN: readonly PrestataireResume[] = []

export function Balayage({
  point,
  etat,
  demander,
  metier,
  sortie,
  surFin,
  surSortie,
  surQuitter,
}: {
  point: PointGeo | null
  etat: EtatPosition
  demander: () => Promise<EtatPosition>
  metier: Metier | undefined
  /** La liste prend le relais : la feuille monte, puis `surSortie`. */
  sortie: boolean
  surFin: (rayon: Rayon) => void
  surSortie: () => void
  surQuitter: () => void
}) {
  const dialogue = useRef<HTMLDialogElement>(null)
  const [son, setSon] = useState(sonActif)
  const [feuille, setFeuille] = useState(false)
  const sobre = useMedia(MOUVEMENT_REDUIT)
  const commune = useCommuneProche(point?.latitude, point?.longitude)
  const echec = !point && (etat.statut === 'refusee' || etat.statut === 'indisponible')

  useEffect(() => {
    const element = dialogue.current
    if (!element || element.open) return
    if (typeof element.showModal === 'function') element.showModal()
    else element.setAttribute('open', '')
  }, [])
  // La page dessous est déjà figée (`html:has(dialog:modal)`) ; sa gouttière de défilement,
  // elle, déborderait sur le bord droit du radar.
  useEffect(() => {
    const racine = document.documentElement
    const avant = racine.style.scrollbarGutter
    racine.style.scrollbarGutter = 'auto'
    return () => {
      racine.style.scrollbarGutter = avant
    }
  }, [])

  const { data, error, refetch, isFetching } = useQuery({
    ...requeteAutour(point ?? NULLE_PART, { metier }),
    enabled: Boolean(point),
  })
  const final = useMemo(() => (data && point ? rayonFinal(data.map((p) => p.distance_km)) : null), [data, point])
  // Les pros que la liste montrera, du plus proche au plus loin.
  const trouves = useMemo(
    () =>
      final && data
        ? data
            .filter((p) => p.distance_km !== null && p.distance_km <= rayonKm(final))
            .sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0))
        : AUCUN,
    [data, final],
  )
  const echelle = final
    ? echelleRadar(
        final,
        trouves.map((p) => p.distance_km),
      )
    : null
  const places = useMemo(
    () => (point && echelle ? placerPros(point, trouves, echelle) : null),
    [point, trouves, echelle],
  )

  // Le temps du radar part du moment où l'on connaît sa position : une nouvelle position recommence.
  const cle = point ? `${point.latitude},${point.longitude}` : ''
  const depart = useRef({ cle: '', t: 0 })
  useEffect(() => {
    depart.current = { cle, t: performance.now() }
  }, [cle])
  const [allumage, setAllumage] = useState({ cle, n: 0 })
  const allumes = allumage.cle === cle ? Math.min(allumage.n, trouves.length) : 0

  // La recherche est finie pour cette position : le radar s'apaise et propose la liste.
  const [terminee, setTerminee] = useState('')
  const fini = Boolean(cle && final && terminee === cle)
  const voir = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (fini) voir.current?.focus({ preventScroll: true })
  }, [fini])

  // La réponse est là : on programme l'allumage de chaque pro, puis la fin de la recherche.
  useEffect(() => {
    if (!cle || !final) return
    const ecoule = performance.now() - depart.current.t
    const { revelations, fin: finMs } = chronologie(trouves.length, ecoule, sobre)
    const minuteries = revelations.map((t, i) =>
      window.setTimeout(
        () => setAllumage((avant) => ({ cle, n: avant.cle === cle ? Math.max(avant.n, i + 1) : i + 1 })),
        Math.max(0, t - ecoule),
      ),
    )
    minuteries.push(window.setTimeout(() => setTerminee(cle), Math.max(0, finMs - ecoule)))
    return () => minuteries.forEach((m) => window.clearTimeout(m))
  }, [cle, final, trouves.length, sobre])

  const quitter = useRef(surSortie)
  useEffect(() => {
    quitter.current = surSortie
  })
  useEffect(() => {
    if (!sortie) return
    const minuterie = window.setTimeout(() => quitter.current(), sobre ? 0 : SORTIE_MS)
    return () => window.clearTimeout(minuterie)
  }, [sortie, sobre])

  // Un pro de plus : une petite vibration, et le « blip » s'il est activé.
  const avant = useRef(0)
  useEffect(() => {
    if (allumes > avant.current) {
      vibrer()
      if (son) blip()
    }
    avant.current = allumes
  }, [allumes, son])

  const panne = Boolean(error && !data)
  const visibles = useMemo(
    () => (places ? trouves.slice(0, allumes).map((pro) => ({ pro, place: places.get(pro.id)! })) : []),
    [places, trouves, allumes],
  )
  const pluriel = allumes > 1 ? 's' : ''

  return (
    <dialog
      ref={dialogue}
      aria-label="Radar : recherche des pros autour de vous"
      onCancel={(e) => {
        e.preventDefault()
        surQuitter()
      }}
      className="radar-ecran radar-entree m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden p-0 text-white"
    >
      <div className="radar-trame pointer-events-none absolute inset-0" />
      <div
        className={cn(
          'relative flex h-full flex-col items-center px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          sortie && 'radar-recul',
        )}
      >
        <div className="flex w-full max-w-3xl justify-between">
          <button
            type="button"
            onClick={surQuitter}
            aria-label="Arrêter la recherche"
            className={variantesBouton({ variante: 'verre', taille: 'icone' })}
          >
            <X className="size-5" weight="bold" aria-hidden />
          </button>
          <button
            type="button"
            aria-pressed={son}
            aria-label="Son du radar"
            onClick={() => {
              reglerSon(!son)
              setSon(!son)
              if (!son) blip()
            }}
            className={variantesBouton({ variante: 'verre', taille: 'icone' })}
          >
            {son ? (
              <SpeakerHigh className="size-5" weight="fill" aria-hidden />
            ) : (
              <SpeakerSlash className="size-5" weight="bold" aria-hidden />
            )}
          </button>
        </div>

        <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-6 py-4 lg:gap-8">
          <DisqueRadar
            pros={visibles}
            metier={metier}
            emet={!echec && !panne}
            calme={fini}
            echelle={echelle ? formaterEchelle(echelle) : undefined}
          />

          <div role="status" className="w-full max-w-md space-y-1.5 text-center">
            <h1 className="text-[28px] leading-tight font-bold tracking-tight [text-shadow:0_2px_16px_rgb(60_0_0/0.35)] lg:text-[34px]">
              {echec ? (
                'Où êtes-vous ?'
              ) : panne ? (
                'Recherche arrêtée'
              ) : !point ? (
                'On vous localise…'
              ) : allumes > 0 ? (
                <>
                  <span key={allumes} className="radar-compte tabular-nums">
                    {allumes}
                  </span>{' '}
                  pro{pluriel} trouvé{pluriel}
                </>
              ) : final && trouves.length === 0 ? (
                'Personne tout près'
              ) : (
                'Recherche en cours…'
              )}
            </h1>
            <p className="flex min-h-6 items-center justify-center gap-1.5 text-[15px] font-semibold text-white/85">
              {echec ? (
                'Votre téléphone n’a pas donné sa position.'
              ) : panne ? (
                <span role="alert">{messageErreur(error)}</span>
              ) : point ? (
                <>
                  <MapPinLine className="size-[18px]" weight="fill" aria-hidden />
                  {commune.libelle} · {metier ? METIERS[metier] : 'Tous les services'}
                </>
              ) : (
                'Une seconde…'
              )}
            </p>
          </div>
        </div>

        <div className="flex min-h-[132px] w-full max-w-3xl items-center justify-center">
          {echec || panne ? (
            <div className="grid w-full max-w-sm gap-2.5">
              {echec && (
                <button
                  type="button"
                  onClick={() => setFeuille(true)}
                  className={cn(variantesBouton({ variante: 'clair', taille: 'grande' }), 'text-primary-fonce')}
                >
                  <MapPinLine className="size-5" weight="fill" aria-hidden /> Choisir ma commune
                </button>
              )}
              <button
                type="button"
                onClick={() => void (echec ? demander() : refetch())}
                disabled={isFetching}
                className={variantesBouton({ variante: echec ? 'verre' : 'clair', taille: 'grande' })}
              >
                <ArrowClockwise className="size-5" weight="bold" aria-hidden /> Réessayer
              </button>
            </div>
          ) : (
            <div className="grid w-full justify-items-center gap-3">
              <Bandeau pros={visibles.map((v) => v.pro)} cherche={!final || allumes < trouves.length} />
              {/* La place du bouton est gardée : rien ne bouge quand il apparaît. */}
              <div className="flex h-14 w-full max-w-sm">
                {fini && final && (
                  <button
                    ref={voir}
                    type="button"
                    onClick={() => surFin(final)}
                    className={cn(
                      variantesBouton({ variante: 'clair', taille: 'grande' }),
                      'radar-arrivee w-full text-primary-fonce shadow-[0_12px_32px_-10px_rgb(40_0_0/0.8)]',
                    )}
                  >
                    {libelleVoir(trouves.length)}
                    <ArrowRight className="size-5" weight="bold" aria-hidden />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {sortie && <div className="radar-feuille absolute inset-0 z-30 bg-background" />}

      <FeuilleCommunes
        ouverte={feuille}
        surFermeture={() => setFeuille(false)}
        surChoix={(c) => definirPosition(CENTRES_COMMUNES[c], 'commune', c)}
      />
    </dialog>
  )
}

/** Le bouton qui fait passer à la liste. */
function libelleVoir(n: number): string {
  if (n === 0) return 'Voir les résultats'
  return n === 1 ? 'Voir le pro' : `Voir les ${n} pros`
}

/** Les pros trouvés glissent dans le bandeau ; des places vides qui pulsent tant qu'on cherche. */
function Bandeau({ pros, cherche }: { pros: readonly PrestataireResume[]; cherche: boolean }) {
  const vides = cherche && pros.length === 0 ? 3 : 0
  return (
    <div className="-mx-5 w-[calc(100%+2.5rem)] defile-x px-5">
      <ul aria-hidden className="mx-auto flex w-max gap-2.5">
        {pros.map((p) => (
          <li
            key={p.id}
            className="radar-arrivee flex h-[60px] items-center gap-2.5 rounded-[20px] bg-white/14 py-2 pr-4 pl-2 ring-1 ring-white/25 backdrop-blur-md ring-inset"
          >
            <PhotoPrestataire prestataire={p} className="size-11 text-sm ring-2 ring-white/70" />
            <span className="max-w-[124px] min-w-0">
              <span className="block truncate text-[14px] leading-tight font-bold">{p.nom}</span>
              <span className="block text-[13px] font-semibold text-white/80">{distancePrestataire(p)}</span>
            </span>
          </li>
        ))}
        {Array.from({ length: vides }, (_, i) => (
          <li
            key={`vide-${i}`}
            className="flex h-[60px] w-[150px] items-center gap-2.5 rounded-[20px] motion-safe:animate-pulse bg-white/10 px-2 ring-1 ring-white/15 ring-inset"
            style={{ animationDelay: `${i * 160}ms` }}
          >
            <span className="size-11 rounded-full bg-white/15" />
            <span className="flex-1 space-y-1.5">
              <span className="block h-2.5 w-16 rounded-full bg-white/20" />
              <span className="block h-2.5 w-10 rounded-full bg-white/15" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
