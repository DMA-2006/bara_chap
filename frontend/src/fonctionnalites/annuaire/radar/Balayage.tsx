/**
 * Le radar en plein écran, sur une vraie carte. On voit la recherche se faire :
 * 1. la carte du pays, le temps de se localiser (GPS refusé ou muet : on choisit sa commune) ;
 * 2. un zoom jusqu'à chez soi ;
 * 3. la zone s'élargit, 1 km, 3 km, 5 km… (plus loin seulement s'il le faut) ; les pros
 *    surgissent à leur place sur la carte et dans le panneau, puis `surFin(rayon)`.
 *
 * C'est un <dialog> modal : le focus reste dedans, Échap revient à la liste des pros.
 */
import { ArrowRight, Check, MapPinLine, SpeakerHigh, SpeakerSlash, X } from '@phosphor-icons/react'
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
import { CarteRadar } from './CarteRadar'
import { LIBELLES_RAYON, PALIERS, type Rayon, rayonFinal, rayonKm } from './placement'
import { blip, reglerSon, sonActif, vibrer } from './son'

/** Toute la Côte d'Ivoire : la vue de départ. */
const PAYS = { centre: { latitude: 7.55, longitude: -5.55 }, rayon_km: 330 }
/** Le zoom « chez vous » : quelques rues. */
const RUES_KM = 0.4

/** Étapes avant les paliers : la carte du pays, puis « chez vous ». */
const ETAPE_PAYS = -2
const ETAPE_RUES = -1

const DUREES_MS = { pays: 900, rues: 2600, palier: 1500, sobre: 500 }
/** Le dernier palier reste un peu plus longtemps : on voit qui a été trouvé. */
const POSE_FINALE_MS = 1300

const AUCUN: readonly PrestataireResume[] = []

export function Balayage({
  point,
  etat,
  demander,
  metier,
  surFin,
  surQuitter,
}: {
  point: PointGeo | null
  etat: EtatPosition
  demander: () => Promise<EtatPosition>
  metier: Metier | undefined
  surFin: (rayon: Rayon) => void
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

  const { data, error, refetch, isFetching } = useQuery({
    ...requeteAutour(point ?? PAYS.centre, { metier }),
    enabled: Boolean(point),
  })
  // L'avancement appartient à un point : une nouvelle position reprend depuis le début.
  const cle = point ? `${point.latitude},${point.longitude}` : ''
  const [avancement, setAvancement] = useState({ cle, etape: ETAPE_PAYS })
  const etape = avancement.cle === cle ? avancement.etape : ETAPE_PAYS
  const palier = etape >= 0 ? PALIERS[etape]! : null
  const final = useMemo(() => (data && point ? rayonFinal(data.map((p) => p.distance_km)) : null), [data, point])
  const arrive = palier !== null && final !== null && rayonKm(palier) >= rayonKm(final)
  const trouves = useMemo(
    () => (palier && data ? data.filter((p) => p.distance_km !== null && p.distance_km <= rayonKm(palier)) : AUCUN),
    [data, palier],
  )

  const fin = useRef(surFin)
  useEffect(() => {
    fin.current = surFin
  })

  // Une étape après l'autre. À 5 km sans réponse du back, on attend : l'effet repart à son arrivée.
  useEffect(() => {
    if (!cle || (final === null && palier === '5')) return
    const duree = sobre
      ? DUREES_MS.sobre
      : etape === ETAPE_PAYS
        ? DUREES_MS.pays
        : etape === ETAPE_RUES
          ? DUREES_MS.rues
          : DUREES_MS.palier
    const minuterie = window.setTimeout(
      () => {
        if (arrive && final) fin.current(final)
        else setAvancement({ cle, etape: etape + 1 })
      },
      duree + (arrive ? POSE_FINALE_MS : 0),
    )
    return () => window.clearTimeout(minuterie)
  }, [cle, etape, palier, final, arrive, sobre])

  // Un pro de plus : une petite vibration, et le « blip » s'il est activé.
  const n = trouves.length
  const avant = useRef(0)
  useEffect(() => {
    if (n > avant.current) {
      vibrer()
      if (son) blip()
    }
    avant.current = n
  }, [n, son])

  const vue =
    !point || etape === ETAPE_PAYS
      ? PAYS
      : {
          centre: point,
          rayon_km:
            palier === null
              ? RUES_KM
              : palier === 'ville'
                ? Math.max(12, ...trouves.map((p) => (p.distance_km ?? 0) * 1.1))
                : rayonKm(palier),
        }

  const panne = Boolean(error && !data)
  const pluriel = n > 1 ? 's' : ''
  const titre = echec
    ? 'Où êtes-vous ?'
    : panne
      ? 'Recherche arrêtée'
      : etape === ETAPE_PAYS
        ? 'On vous localise…'
        : etape === ETAPE_RUES
          ? 'Vous êtes ici'
          : arrive
            ? n > 0
              ? `${n} pro${pluriel} trouvé${pluriel}`
              : 'Personne tout près'
            : palier === 'ville'
              ? 'On cherche dans toute la ville…'
              : `On cherche à ${LIBELLES_RAYON[palier!]}…`

  return (
    <dialog
      ref={dialogue}
      aria-label="Radar : recherche des pros autour de vous"
      onCancel={(e) => {
        e.preventDefault()
        surQuitter()
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-card p-0 text-foreground"
    >
      <div className="radar-sous-panneau flex h-full animate-fondu flex-col lg:flex-row-reverse">
        <CarteRadar
          centre={vue.centre}
          rayon_km={vue.rayon_km}
          pros={trouves}
          metier={metier}
          vol_s={sobre ? 0 : etape === ETAPE_RUES ? 2 : 0.9}
          etiquette={palier ? LIBELLES_RAYON[palier] : undefined}
          balaie={!echec && !panne}
          className="min-h-0 flex-1"
        />

        <div className="relative z-10 -mt-7 flex shrink-0 flex-col gap-4 rounded-t-[28px] bg-card px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-12px_32px_-16px_rgb(60_20_10/0.4)] lg:mt-0 lg:w-[420px] lg:justify-center lg:gap-6 lg:rounded-none lg:px-8">
          <div role="status" className="space-y-1">
            <h1 key={titre} className="animate-fondu text-[26px] leading-tight font-bold tracking-tight lg:text-[32px]">
              {titre}
            </h1>
            <p className="flex min-h-6 items-center gap-1.5 text-[15px] font-semibold text-muted-foreground">
              {echec ? (
                'Votre téléphone n’a pas donné sa position.'
              ) : panne ? (
                <span role="alert">{messageErreur(error)}</span>
              ) : (
                point && (
                  <>
                    <MapPinLine className="size-[18px] text-primary" weight="fill" aria-hidden />
                    {commune.libelle} · {metier ? METIERS[metier] : 'Tous les services'}
                  </>
                )
              )}
            </p>
          </div>

          {echec || !point ? (
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setFeuille(true)}
                className={variantesBouton({ variante: echec ? 'principal' : 'contour', taille: 'grande' })}
              >
                <MapPinLine className="size-5" weight="fill" aria-hidden /> Choisir ma commune
              </button>
              {echec && (
                <button
                  type="button"
                  onClick={() => void demander()}
                  className={variantesBouton({ variante: 'doux', taille: 'grande' })}
                >
                  Réessayer
                </button>
              )}
            </div>
          ) : panne ? (
            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className={variantesBouton({ taille: 'grande' })}
            >
              Réessayer
            </button>
          ) : (
            <>
              <Paliers etape={etape} arrive={arrive} />
              <Trouves pros={trouves} cherche={!arrive} />
              <button
                type="button"
                disabled={n === 0 || !final}
                onClick={() => final && surFin(final)}
                className={variantesBouton({ taille: 'grande' })}
              >
                Voir les pros <ArrowRight className="size-5" weight="bold" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-between p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={surQuitter}
          aria-label="Arrêter la recherche"
          className={cn(variantesBouton({ variante: 'clair', taille: 'icone' }), 'pointer-events-auto shadow-flottant')}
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
          className={cn(variantesBouton({ variante: 'clair', taille: 'icone' }), 'pointer-events-auto shadow-flottant')}
        >
          {son ? (
            <SpeakerHigh className="size-5 text-primary" weight="fill" aria-hidden />
          ) : (
            <SpeakerSlash className="size-5" weight="bold" aria-hidden />
          )}
        </button>
      </div>

      <FeuilleCommunes
        ouverte={feuille}
        surFermeture={() => setFeuille(false)}
        surChoix={(c) => definirPosition(CENTRES_COMMUNES[c], 'commune', c)}
      />
    </dialog>
  )
}

/** Où en est la recherche : une barre par distance, qui se remplit pendant qu'on la balaie. */
function Paliers({ etape, arrive }: { etape: number; arrive: boolean }) {
  return (
    <ol aria-hidden className="grid grid-cols-5 gap-1.5">
      {PALIERS.map((r, i) => {
        const fait = i < etape || (i === etape && arrive)
        return (
          <li key={r} className="space-y-1.5">
            <span className="block h-1.5 overflow-hidden rounded-full bg-border">
              {(fait || i === etape) && (
                <span className={cn('block h-full rounded-full bg-primary', !fait && 'radar-jauge')} />
              )}
            </span>
            <span
              className={cn(
                'flex items-center justify-center gap-0.5 text-xs font-bold',
                i <= etape ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              {fait && <Check className="size-3" weight="bold" />}
              {r === 'ville' ? 'Ville' : LIBELLES_RAYON[r]}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Les pros trouvés, du plus proche au plus loin ; des places vides qui pulsent tant qu'on cherche. */
function Trouves({ pros, cherche }: { pros: readonly PrestataireResume[]; cherche: boolean }) {
  const vides = cherche ? Math.max(1, 4 - pros.length) : 0
  return (
    <ul className="-mx-5 flex h-[104px] gap-3 overflow-x-auto px-5 pt-1 [scrollbar-width:none] lg:mx-0 lg:h-auto lg:flex-wrap lg:px-0">
      {pros.map((p, i) => (
        <li
          key={p.id}
          className="radar-trouve w-[76px] shrink-0 text-center"
          style={{ animationDelay: `${300 + (i % 6) * 180}ms` }}
        >
          <PhotoPrestataire prestataire={p} className="mx-auto size-14 text-base" />
          <span className="mt-1 block truncate text-xs font-semibold">{p.nom}</span>
          <span className="block text-xs font-bold text-primary">{distancePrestataire(p)}</span>
        </li>
      ))}
      {Array.from({ length: vides }, (_, i) => (
        <li key={`vide-${i}`} aria-hidden className="w-[76px] shrink-0 animate-pulse">
          <span className="mx-auto block size-14 rounded-full bg-border/70" />
          <span className="mx-auto mt-2 block h-2.5 w-12 rounded-full bg-border/70" />
        </li>
      ))}
    </ul>
  )
}
