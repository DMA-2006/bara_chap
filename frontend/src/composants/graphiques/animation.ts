/**
 * L'apparition animée des graphiques : le tracé se dessine quand le graphique entre à l'écran,
 * les chiffres défilent jusqu'à leur valeur. Tout est immédiat si l'utilisateur a demandé
 * moins d'animations (`prefers-reduced-motion`) ou si le navigateur ne sait pas observer.
 */
import { type RefObject, useEffect, useRef, useState } from 'react'

/** La courbe des transitions : départ vif, arrivée douce (comme iOS). */
export const COURBE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** Durée du tracé d'un graphique, en millisecondes. */
export const DUREE_TRACE = 1100

/** Vrai si l'utilisateur a demandé moins d'animations. */
export function mouvementReduit(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

/**
 * Vrai dès que l'élément est visible (au moins un quart), une fois pour toutes. Sans
 * `IntersectionObserver`, vrai à l'image suivante : la transition CSS part quand même de zéro.
 */
export function useVisible<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  // Sans `requestAnimationFrame` (rendu de test), rien à animer : visible d'emblée.
  const [visible, setVisible] = useState(() => typeof requestAnimationFrame !== 'function')
  useEffect(() => {
    const element = ref.current
    if (mouvementReduit() || typeof IntersectionObserver === 'undefined' || !element) {
      if (typeof requestAnimationFrame !== 'function') return
      const image = requestAnimationFrame(() => setVisible(true))
      return () => cancelAnimationFrame(image)
    }
    const observateur = new IntersectionObserver(
      ([entree]) => {
        if (entree?.isIntersecting) {
          setVisible(true)
          observateur.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    observateur.observe(element)
    return () => observateur.disconnect()
  }, [])
  return [ref, visible]
}

const sortieDouce = (t: number) => 1 - (1 - t) ** 3

/**
 * La valeur affichée par un compteur : défile de la précédente (0 au départ) jusqu'à `cible`
 * quand `actif` est vrai. Les entiers restent entiers pendant le défilement.
 */
export function useValeurAnimee(cible: number, actif: boolean, duree = DUREE_TRACE): number {
  const reduit = mouvementReduit() || typeof requestAnimationFrame !== 'function'
  const [valeur, setValeur] = useState(reduit ? cible : 0)
  const depart = useRef(reduit ? cible : 0)
  useEffect(() => {
    if (!actif) return
    if (reduit) {
      // La valeur affichée est alors directement `cible` (voir le retour du hook).
      depart.current = cible
      return
    }
    const de = depart.current
    const entier = Number.isInteger(cible) && Number.isInteger(de)
    let image = 0
    let debut: number | null = null
    const pas = (instant: number) => {
      debut ??= instant
      const t = Math.min(1, (instant - debut) / duree)
      const v = de + (cible - de) * sortieDouce(t)
      setValeur(entier ? Math.round(v) : v)
      depart.current = v
      if (t < 1) image = requestAnimationFrame(pas)
      else depart.current = cible
    }
    image = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(image)
  }, [cible, actif, duree, reduit])
  return reduit ? cible : valeur
}

/** Le style de transition d'un tracé qui se dessine, avec un retard (cascade). */
export function transitionTrace(retard = 0, proprietes = 'stroke-dashoffset'): { transition: string } {
  return { transition: `${proprietes} ${DUREE_TRACE}ms ${COURBE} ${retard}ms` }
}
