/**
 * Itineraire — aller vers un lieu SANS quitter l'application : carte intégrée avec « Vous »
 * (point bleu) et la destination (épingle rouge, ou zone si la position est approximative), le
 * chemin par la route comme sur un GPS (temps de trajet écrit dessus), et une grande flèche de direction. « Boussole » fait
 * tourner la flèche avec le téléphone (si l'appareil le permet) ; sinon, la flèche se lit
 * comme la carte, nord en haut.
 *
 *   <Itineraire destination={{ latitude, longitude }} libelle="Chez Awa" />
 *   <Itineraire destination={p.position_approx} libelle={p.nom} approx rayon_m={150} depart={point} />
 *
 * Props :
 * - `destination: PointGeo`, `libelle: string` (nom du lieu) ;
 * - `depart?: PointGeo | null` : sinon la position du téléphone, suivie en direct
 *   (`usePosition({ suivre })`), avec un bouton « Me localiser » tant qu'elle est inconnue ;
 * - `approx?: boolean`, `rayon_m?: number` (150 par défaut) : zone au lieu d'une épingle ;
 * - `hauteur?: number` (280 par défaut), `className`.
 */
import { ArrowUp, Compass, Crosshair } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'

import { formaterDuree, requeteItineraire } from '@/api/itineraires'

import { angleFleche, useBoussole } from '@/lib/geo/boussole'
import { cap, distanceKm, formaterDistance, versLe, type PointGeo } from '@/lib/geo/distance'
import { usePosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { CarteIntegree } from './CarteIntegree'
import type { MarqueurCarte } from './types'

export function Itineraire({
  destination,
  libelle,
  depart,
  approx = false,
  rayon_m = 150,
  hauteur = 280,
  className,
}: {
  destination: PointGeo
  libelle: string
  depart?: PointGeo | null | undefined
  approx?: boolean
  rayon_m?: number
  hauteur?: number
  className?: string
}) {
  const { etat, point: positionTelephone, demander } = usePosition({ auto: true, suivre: true })
  const boussole = useBoussole()
  const moi = depart ?? positionTelephone
  const precision = !depart && etat.statut === 'ok' ? etat.precision_m : null

  const marqueurs: MarqueurCarte[] = [
    approx
      ? { id: 'destination', genre: 'zone', point: destination, rayon_m, libelle }
      : { id: 'destination', genre: 'epingle', point: destination, libelle },
  ]
  if (moi) marqueurs.push({ id: 'vous', genre: 'vous', point: moi, libelle: 'Vous', rayon_m: precision })

  const { data: route } = useQuery(requeteItineraire(moi, destination))
  const chemin = moi ? (route?.points ?? [moi, destination]) : null
  const km = moi ? (route?.distance_km ?? distanceKm(moi, destination)) : null
  const direction = moi ? cap(moi, destination) : null
  const rotation = direction === null ? 0 : angleFleche(direction, boussole.capAppareil)
  const boussoleActive = boussole.statut === 'active'

  return (
    <div className={cn('overflow-hidden rounded-2xl bg-card shadow-carte', className)}>
      <CarteIntegree
        libelle={`Carte : vous et ${libelle}`}
        hauteur={hauteur}
        marqueurs={marqueurs}
        ligne={chemin}
        etiquetteLigne={route ? formaterDuree(route.duree_min) : km === null ? null : formaterDistance(km)}
        ajuster
        zoom={15}
        className="rounded-none"
      />
      <div className="flex items-center gap-4 p-4">
        <span
          className={cn(
            'flex size-16 shrink-0 items-center justify-center rounded-full',
            moi ? 'bg-marque text-white shadow-rouge' : 'bg-muted text-muted-foreground',
          )}
        >
          <ArrowUp
            className="size-8 transition-transform duration-300 ease-out"
            style={{ transform: `rotate(${rotation}deg)` }}
            weight="bold"
            aria-hidden
          />
        </span>
        <div className="min-w-0 flex-1">
          {km !== null && direction !== null ? (
            <>
              <p className="text-[28px] leading-none font-bold tracking-tight tabular-nums">
                {approx && <span className="text-muted-foreground">≈ </span>}
                {route ? formaterDuree(route.duree_min) : formaterDistance(km)}
              </p>
              <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
                {route
                  ? `${formaterDistance(km)} par la route${route.approximatif ? ' (estimation)' : ''}`
                  : `${versLe(direction)} · à vol d’oiseau`}
              </p>
            </>
          ) : (
            <>
              <p className="text-[17px] font-bold">{libelle}</p>
              <p className="text-sm text-muted-foreground">
                {etat.statut === 'demande' ? 'On vous localise…' : 'Localisez-vous pour voir la distance.'}
              </p>
            </>
          )}
        </div>
        {moi ? (
          <button
            type="button"
            onClick={() => void (boussoleActive ? boussole.arreter() : boussole.activer())}
            aria-pressed={boussoleActive}
            aria-label="Boussole"
            disabled={boussole.statut === 'indisponible'}
            className={cn(
              'flex size-12 shrink-0 items-center justify-center rounded-full transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
              boussoleActive ? 'bg-[#0A84FF] text-white' : 'bg-muted text-foreground',
            )}
          >
            <Compass className="size-6" weight={boussoleActive ? 'fill' : 'bold'} aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void demander()}
            disabled={etat.statut === 'demande'}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#0A84FF] px-4 text-sm font-bold text-white transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
          >
            <Crosshair
              className={cn('size-5', etat.statut === 'demande' && 'animate-spin')}
              weight="bold"
              aria-hidden
            />
            Me localiser
          </button>
        )}
      </div>
      {boussole.statut === 'refusee' && (
        <p className="px-4 pb-4 text-[13px] text-muted-foreground">
          Boussole refusée : la flèche suit le nord de la carte.
        </p>
      )}
    </div>
  )
}
