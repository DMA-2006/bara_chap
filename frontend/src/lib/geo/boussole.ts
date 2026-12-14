/**
 * Boussole : l'orientation du téléphone (si l'appareil et l'utilisateur l'autorisent), pour
 * qu'une flèche montre la vraie direction d'un lieu. Sans boussole, la flèche est dessinée
 * depuis le nord (haut de l'écran = nord, comme la carte).
 *
 *   const { capAppareil, statut, activer, arreter } = useBoussole()
 *   <Fleche style={{ rotate: `${angleFleche(capVersLieu, capAppareil)}deg` }} />
 *
 * - `capAppareil` : direction vers laquelle pointe le haut du téléphone, en degrés depuis le
 *   nord (0–360), ou null (inactive / pas de capteur) ;
 * - `statut` : `'inactive'` | `'active'` | `'refusee'` | `'indisponible'` ;
 * - `activer()` : à appeler sur un geste (bouton « Boussole ») — iOS demande alors
 *   l'autorisation ; Android n'en demande pas ;
 * - `angleFleche(capCible, capAppareil)` : la rotation à donner à une flèche qui pointe vers le
 *   haut au repos.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import { normaliserAngle } from './distance'

export type StatutBoussole = 'inactive' | 'active' | 'refusee' | 'indisponible'

/** Rotation (degrés, sens horaire) d'une flèche « vers le haut » pour viser `capCible`. */
export function angleFleche(capCible: number, capAppareil: number | null): number {
  return normaliserAngle(capCible - (capAppareil ?? 0))
}

type EvenementOrientation = DeviceOrientationEvent & { webkitCompassHeading?: number }
type ConstructeurIOS = { requestPermission?: () => Promise<'granted' | 'denied'> }

/** Le cap de l'appareil lu dans un événement, ou null s'il n'est pas absolu (pas de nord fiable). */
export function capDepuisEvenement(e: EvenementOrientation, angleEcran = 0): number | null {
  if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
    return normaliserAngle(e.webkitCompassHeading + angleEcran)
  }
  if (e.absolute && typeof e.alpha === 'number') return normaliserAngle(360 - e.alpha + angleEcran)
  return null
}

export function useBoussole() {
  const [statut, setStatut] = useState<StatutBoussole>('inactive')
  const [capAppareil, setCap] = useState<number | null>(null)
  const nettoyer = useRef<(() => void) | null>(null)

  const arreter = useCallback(() => {
    nettoyer.current?.()
    nettoyer.current = null
    setCap(null)
    setStatut('inactive')
  }, [])

  const activer = useCallback(async (): Promise<StatutBoussole> => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setStatut('indisponible')
      return 'indisponible'
    }
    const ios = window.DeviceOrientationEvent as unknown as ConstructeurIOS
    if (typeof ios.requestPermission === 'function') {
      try {
        if ((await ios.requestPermission()) !== 'granted') {
          setStatut('refusee')
          return 'refusee'
        }
      } catch {
        setStatut('refusee')
        return 'refusee'
      }
    }
    nettoyer.current?.()
    let dernier = 0
    const surEvenement = (e: Event) => {
      const cap = capDepuisEvenement(e as EvenementOrientation, screen.orientation?.angle ?? 0)
      if (cap === null) return
      // 10 lectures par seconde suffisent à une flèche fluide (transition CSS).
      const maintenant = performance.now()
      if (maintenant - dernier < 100) return
      dernier = maintenant
      setCap(Math.round(cap))
    }
    // Android : « deviceorientationabsolute » donne le nord ; iOS : webkitCompassHeading.
    const nom = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    window.addEventListener(nom, surEvenement)
    nettoyer.current = () => window.removeEventListener(nom, surEvenement)
    setStatut('active')
    return 'active'
  }, [])

  useEffect(() => () => nettoyer.current?.(), [])

  return { capAppareil, statut, activer, arreter }
}
