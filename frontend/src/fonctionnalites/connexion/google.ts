/**
 * « Continuer avec Google » (Google Identity Services).
 *
 * Le script de Google n'est chargé que sur les pages Connexion et Inscription, et seulement si
 * VITE_GOOGLE_CLIENT_ID est défini : sans lui, aucun bouton, aucun appel à Google. Le jeton
 * d'identité reçu est vérifié par le back (POST /auth/google), jamais lu ici.
 */
import { useMutation } from '@tanstack/react-query'

import { connecterAvecGoogle, estInscriptionParGoogle } from '@/api/auth-google'

export const SCRIPT_GOOGLE = 'https://accounts.google.com/gsi/client'

/** Lu à chaque appel : les tests le changent avec `vi.stubEnv`. */
export function idClientGoogle(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? ''
}

type OptionsBouton = {
  type: 'standard'
  theme: 'outline' | 'filled_blue' | 'filled_black'
  size: 'large'
  shape: 'pill' | 'rectangular'
  text: 'continue_with' | 'signin_with' | 'signup_with'
  logo_alignment: 'left' | 'center'
  width: number
  locale: string
}

export type IdentiteGoogle = {
  initialize: (options: {
    client_id: string
    callback: (reponse: { credential?: string }) => void
    ux_mode: 'popup'
    context: 'signin' | 'signup'
    itp_support: boolean
    cancel_on_tap_outside: boolean
  }) => void
  renderButton: (parent: HTMLElement, options: OptionsBouton) => void
}

declare global {
  interface Window {
    google?: { accounts?: { id?: IdentiteGoogle } }
  }
}

let chargement: Promise<IdentiteGoogle> | null = null

/** Charge le script de Google une seule fois ; un échec permet de réessayer plus tard. */
export function chargerGoogle(): Promise<IdentiteGoogle> {
  chargement ??= new Promise<IdentiteGoogle>((resoudre, rejeter) => {
    const deja = window.google?.accounts?.id
    if (deja) {
      resoudre(deja)
      return
    }
    const script = document.createElement('script')
    script.src = SCRIPT_GOOGLE
    script.async = true
    script.onload = () => {
      const identite = window.google?.accounts?.id
      if (identite) resoudre(identite)
      else rejeter(new Error('Google Identity Services absent'))
    }
    script.onerror = () => {
      script.remove()
      rejeter(new Error('Google Identity Services injoignable'))
    }
    document.head.append(script)
  }).catch((erreur: unknown) => {
    chargement = null
    throw erreur
  })
  return chargement
}

/** Adresse vérifiée par Google, à terminer sur la page Inscription (gardée en mémoire seulement). */
export type InscriptionGoogle = { jeton: string; email: string; nom: string }

let enAttente: InscriptionGoogle | null = null

export function garderInscriptionGoogle(inscription: InscriptionGoogle | null): void {
  enAttente = inscription
}

export function lireInscriptionGoogle(): InscriptionGoogle | null {
  return enAttente
}

/** Envoie le jeton de Google au back : connexion, ou inscription à terminer. */
export function useConnexionGoogle({
  onConnecte,
  onInscription,
}: {
  onConnecte: (jeton: string) => Promise<void>
  onInscription: (inscription: InscriptionGoogle) => void
}) {
  return useMutation({
    mutationFn: connecterAvecGoogle,
    onSuccess: async (reponse) => {
      if (!estInscriptionParGoogle(reponse)) {
        await onConnecte(reponse.jeton)
        return
      }
      onInscription({ jeton: reponse.jeton_inscription, email: reponse.email, nom: reponse.nom ?? '' })
    },
  })
}
