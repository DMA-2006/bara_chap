/**
 * L'humeur du Gardien, déduite de ce que fait la personne dans un formulaire, sans que les
 * formulaires aient à s'en occuper : le cadre écoute le focus et la saisie de tout ce qu'il
 * contient.
 * - un champ marqué `data-mot-de-passe="cache"` (mot de passe, code secret) : `cache` ;
 * - `data-mot-de-passe="visible"` (mot de passe affiché) : `coucou` ;
 * - un autre champ : `regarde`, les yeux suivant la longueur du texte ;
 * - une alerte qui apparaît (`role="alert"`) : `triste` quelques secondes.
 */
import { type RefObject, useEffect, useState } from 'react'

import type { HumeurGardien } from './Gardien'

export type EtatGardien = { humeur: HumeurGardien; regard: number }

const REPOS: EtatGardien = { humeur: 'repos', regard: 0 }
const DUREE_TRISTE_MS = 2800

/** De la longueur du texte saisi au regard : de -1 (début) à 1 (au bout de ~28 caractères). */
export function regardPour(longueur: number): number {
  return Math.min(1, longueur / 28) * 2 - 1
}

export function etatPour(element: Element | null): EtatGardien {
  if (!(element instanceof HTMLElement)) return REPOS
  const secret = element.closest('[data-mot-de-passe]')?.getAttribute('data-mot-de-passe')
  if (secret === 'cache') return { humeur: 'cache', regard: 0 }
  if (secret === 'visible') return { humeur: 'coucou', regard: 0 }
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return { humeur: 'regarde', regard: regardPour(element.value.length) }
  }
  return REPOS
}

export function useHumeurDuFormulaire(cadre: RefObject<HTMLElement | null>): EtatGardien {
  const [etat, setEtat] = useState<EtatGardien>(REPOS)
  const [triste, setTriste] = useState(false)

  useEffect(() => {
    const noeud = cadre.current
    if (!noeud) return
    // Après un clic (afficher le mot de passe) ou une saisie, on relit l'élément actif.
    let image = 0
    const relire = () => {
      cancelAnimationFrame(image)
      image = requestAnimationFrame(() => {
        const actif = document.activeElement
        setEtat(actif && noeud.contains(actif) ? etatPour(actif) : REPOS)
      })
    }
    const evenements = ['focusin', 'focusout', 'input', 'click'] as const
    for (const nom of evenements) noeud.addEventListener(nom, relire)

    let minuterie = 0
    const observateur = new MutationObserver((changements) => {
      const alerte = changements.some((c) =>
        [...c.addedNodes].some(
          (n) => n instanceof HTMLElement && (n.matches('[role="alert"]') || n.querySelector('[role="alert"]')),
        ),
      )
      if (!alerte) return
      setTriste(true)
      window.clearTimeout(minuterie)
      minuterie = window.setTimeout(() => setTriste(false), DUREE_TRISTE_MS)
    })
    observateur.observe(noeud, { childList: true, subtree: true })

    return () => {
      for (const nom of evenements) noeud.removeEventListener(nom, relire)
      cancelAnimationFrame(image)
      window.clearTimeout(minuterie)
      observateur.disconnect()
    }
  }, [cadre])

  return triste ? { humeur: 'triste', regard: 0 } : etat
}

/** Ce que dit le Gardien dans sa bulle. */
export const PAROLES: Readonly<Record<HumeurGardien, string>> = {
  repos: 'Bienvenue chez BARA’CHAP !',
  regarde: 'Je note…',
  cache: 'Je ne regarde pas !',
  coucou: 'Oups, je vois tout !',
  content: 'C’est tout bon !',
  triste: 'Oh… on réessaie ?',
}
