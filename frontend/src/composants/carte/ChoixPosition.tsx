/**
 * ChoixPosition — poser un lieu sur une carte intégrée : épingle rouge déplaçable (on la fait
 * glisser, ou on touche la carte), bouton rond « Ma position » (GPS haute précision), repli
 * « Choisir une commune » (feuille), commune détectée et Plus Code affichés dessous.
 *
 *   <ChoixPosition
 *     valeur={lieu}                    // { latitude, longitude } initial, facultatif
 *     surChoix={(choix) => …}          // { latitude, longitude, commune, pluscode }
 *     hauteur={260}
 *   />
 *
 * `surChoix` est appelé à chaque pose de l'épingle (et quand la commune est confirmée par le
 * back) avec : `latitude`, `longitude` (6 décimales), `commune` (code, ou null hors du pays),
 * `pluscode` (code complet, ex. « 6CQQ8WP6+HC »). Sans `valeur`, la position déjà connue de la
 * session est reprise ; sinon la carte montre Abidjan et invite à toucher « Ma position ».
 */
import { Crosshair, MapPinArea, MapPinLine, Warning } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'

import type { Commune } from '@/api/types'
import { TuileIcone } from '@/composants/TuileIcone'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import type { PointGeo } from '@/lib/geo/distance'
import { plusCode } from '@/lib/geo/pluscode'
import { useCommuneProche } from '@/lib/geo/useCommuneProche'
import { usePosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { CarteIntegree } from './CarteIntegree'
import { EtiquettePlusCode } from './EtiquettePlusCode'
import { FeuilleCommunes } from './FeuilleCommunes'

export type ChoixLieu = { latitude: number; longitude: number; commune: Commune | null; pluscode: string }

const six = (n: number) => Number(n.toFixed(6))

export function ChoixPosition({
  valeur,
  surChoix,
  hauteur = 260,
  className,
}: {
  valeur?: PointGeo | null | undefined
  surChoix: (choix: ChoixLieu) => void
  hauteur?: number
  className?: string
}) {
  const { etat, point: positionConnue, demander } = usePosition()
  const [point, setPoint] = useState<PointGeo | null>(valeur ?? positionConnue)
  const [feuille, setFeuille] = useState(false)
  const detectee = useCommuneProche(point?.latitude, point?.longitude)
  const rappel = useRef(surChoix)
  useEffect(() => {
    rappel.current = surChoix
  })

  const dansLePays = detectee.dansLePays !== false
  useEffect(() => {
    if (!point) return
    rappel.current({
      latitude: six(point.latitude),
      longitude: six(point.longitude),
      commune: dansLePays ? detectee.commune : null,
      pluscode: plusCode(point.latitude, point.longitude),
    })
  }, [point, detectee.commune, dansLePays])

  // Le GPS a répondu après un toucher sur « Ma position » : l'épingle y va.
  const localiser = async () => {
    const resultat = await demander()
    if (resultat.statut === 'ok') setPoint({ latitude: resultat.lat, longitude: resultat.lng })
  }

  const recherche = etat.statut === 'demande'
  return (
    <div className={cn('space-y-3', className)}>
      <div className="relative">
        <CarteIntegree
          libelle="Carte : placez l’épingle sur le lieu"
          hauteur={hauteur}
          centre={point}
          zoom={point ? 16 : 12}
          marqueurs={point ? [{ id: 'lieu', genre: 'epingle', point, libelle: 'Lieu choisi', deplacable: true }] : []}
          surClicCarte={setPoint}
          surDeplacement={(_, p) => setPoint(p)}
        />
        {!point && (
          <p className="pointer-events-none absolute inset-x-0 top-3 z-10 mx-auto w-max max-w-[90%] animate-apparition rounded-full bg-card/95 px-3.5 py-1.5 text-center text-[13px] font-semibold shadow-flottant">
            Touchez la carte pour placer l’épingle
          </p>
        )}
        <button
          type="button"
          onClick={() => void localiser()}
          disabled={recherche}
          aria-label="Ma position"
          className="absolute right-3 bottom-6 z-10 flex h-11 items-center gap-1.5 rounded-full bg-card pr-4 pl-3 text-sm font-bold text-[#0A84FF] shadow-flottant transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-80"
        >
          <Crosshair className={cn('size-5', recherche && 'animate-spin')} weight="bold" aria-hidden />
          {recherche ? 'Recherche…' : 'Ma position'}
        </button>
      </div>

      {(etat.statut === 'refusee' || etat.statut === 'indisponible') && !point && (
        <p className="flex items-start gap-2 rounded-xl bg-attention/18 px-3 py-2.5 text-sm font-medium text-attention-fonce">
          <Warning className="mt-0.5 size-4 shrink-0" weight="fill" aria-hidden />
          {etat.statut === 'refusee'
            ? 'Position refusée. Touchez la carte ou choisissez votre commune.'
            : 'Position introuvable. Touchez la carte ou choisissez votre commune.'}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {point ? (
          <span className="flex min-w-0 items-center gap-2.5">
            <TuileIcone icone={MapPinArea} teinte={dansLePays ? 'marque' : 'orange'} taille="sm" />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-bold" aria-live="polite">
                {dansLePays ? (detectee.libelle ?? '…') : 'Hors de Côte d’Ivoire'}
              </span>
              {detectee.ville && dansLePays && (
                <span className="block text-xs text-muted-foreground">{detectee.ville}</span>
              )}
            </span>
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Aucun lieu choisi</span>
        )}
        {point && <EtiquettePlusCode point={point} commune={dansLePays ? detectee.libelle : null} />}
        <button
          type="button"
          onClick={() => setFeuille(true)}
          className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MapPinLine className="size-[18px]" weight="bold" aria-hidden /> Choisir une commune
        </button>
      </div>

      <FeuilleCommunes
        ouverte={feuille}
        surFermeture={() => setFeuille(false)}
        choisie={detectee.commune}
        surChoix={(c) => setPoint(CENTRES_COMMUNES[c])}
      />
    </div>
  )
}
