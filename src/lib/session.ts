/**
 * Jeton de connexion (Bearer, valable 30 jours côté back).
 *
 * Gardé dans IndexedDB plutôt que localStorage, et en mémoire pour les appels. Ce n'est pas
 * une protection contre une faille XSS : c'est la CSP stricte (deploy/nginx.conf) qui l'est.
 */
import { createStore, del, get, set } from 'idb-keyval'

const magasin = createStore('barachap-session', 'cles')
const CLE = 'jeton'
const EVENEMENT_EXPIREE = 'barachap:session-expiree'

let jeton: string | null = null

/** À attendre avant le premier rendu. */
export async function chargerSession(): Promise<void> {
  jeton = (await get<string>(CLE, magasin)) ?? null
}

export function jetonCourant(): string | null {
  return jeton
}

export async function ouvrirSession(nouveau: string): Promise<void> {
  jeton = nouveau
  await set(CLE, nouveau, magasin)
}

export async function fermerSession(): Promise<void> {
  jeton = null
  await del(CLE, magasin)
}

export function signalerSessionExpiree(): void {
  window.dispatchEvent(new Event(EVENEMENT_EXPIREE))
}

export function surSessionExpiree(rappel: () => void): () => void {
  window.addEventListener(EVENEMENT_EXPIREE, rappel)
  return () => window.removeEventListener(EVENEMENT_EXPIREE, rappel)
}
