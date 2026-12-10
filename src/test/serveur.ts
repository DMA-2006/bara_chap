/** Faux back pour les tests (MSW). Chaque test déclare les réponses dont il a besoin. */
import { setupServer } from 'msw/node'

export const serveur = setupServer()

/** Adresse complète d'une route de l'API, telle que le client l'appelle dans jsdom. */
export function url(chemin: string): string {
  return new URL(chemin, window.location.origin).toString()
}
