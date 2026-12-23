/**
 * Le bouton officiel « Continuer avec Google », séparé du formulaire par un « ou ».
 *
 * Bouton de Google (iframe) et non une imitation : c'est la seule façon sûre d'obtenir le
 * jeton d'identité, et Google interdit de le masquer. Sa place est réservée pendant le
 * chargement (pas de saut). Si Google est injoignable, tout le bloc disparaît.
 */
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { cn } from '@/lib/utils'

import {
  chargerGoogle,
  garderInscriptionGoogle,
  idClientGoogle,
  type InscriptionGoogle,
  useConnexionGoogle,
} from './google'

type Props = {
  /** Texte du bouton et de la fenêtre Google : « se connecter » ou « s'inscrire ». */
  contexte: 'signin' | 'signup'
  onConnecte: (jeton: string) => Promise<void>
  onInscription: (inscription: InscriptionGoogle) => void
  /** Où placer le « ou » : avant le bouton (sous un formulaire) ou après (au-dessus). */
  separateur?: 'avant' | 'apres'
  className?: string
}

export function BoutonGoogle(props: Props) {
  if (!idClientGoogle()) return null
  return <BlocGoogle {...props} />
}

/** Page Connexion : une adresse encore inconnue part terminer son inscription, sans code. */
export function BoutonGoogleConnexion({ onConnecte }: { onConnecte: (jeton: string) => Promise<void> }) {
  if (!idClientGoogle()) return null
  return <GoogleVersInscription onConnecte={onConnecte} />
}

function GoogleVersInscription({ onConnecte }: { onConnecte: (jeton: string) => Promise<void> }) {
  const naviguer = useNavigate()
  return (
    <BlocGoogle
      contexte="signin"
      onConnecte={onConnecte}
      onInscription={(inscription) => {
        garderInscriptionGoogle(inscription)
        void naviguer({ to: '/inscription' })
      }}
    />
  )
}

function SeparateurOu() {
  return (
    <div
      role="separator"
      aria-label="ou"
      className="flex items-center gap-3 text-[13px] font-semibold text-muted-foreground"
    >
      <span aria-hidden className="h-px flex-1 bg-border" />
      <span aria-hidden>ou</span>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  )
}

function BlocGoogle({ contexte, onConnecte, onInscription, separateur = 'apres', className }: Props) {
  const conteneur = useRef<HTMLDivElement>(null)
  const [etat, setEtat] = useState<'chargement' | 'pret' | 'echec'>('chargement')
  const connexion = useConnexionGoogle({ onConnecte, onInscription })
  // Stable d'un rendu à l'autre (TanStack Query) : Google n'est initialisé qu'une fois.
  const { mutate: envoyer } = connexion

  useEffect(() => {
    let actif = true
    chargerGoogle()
      .then((google) => {
        const parent = conteneur.current
        if (!actif || !parent) return
        google.initialize({
          client_id: idClientGoogle(),
          callback: ({ credential }) => {
            if (credential) envoyer(credential)
          },
          ux_mode: 'popup',
          context: contexte,
          itp_support: true,
          cancel_on_tap_outside: true,
        })
        google.renderButton(parent, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'center',
          // Google accepte de 200 à 400 px.
          width: Math.max(200, Math.min(400, Math.floor(parent.getBoundingClientRect().width) || 320)),
          locale: 'fr',
        })
        setEtat('pret')
      })
      .catch(() => {
        if (actif) setEtat('echec')
      })
    return () => {
      actif = false
    }
  }, [contexte, envoyer])

  if (etat === 'echec') return null

  return (
    <div className={cn('space-y-5', className)}>
      {separateur === 'avant' && <SeparateurOu />}
      <div className="relative">
        {etat === 'chargement' && (
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 mx-auto h-11 max-w-100 rounded-full bg-muted motion-safe:animate-pulse"
          />
        )}
        <div
          ref={conteneur}
          aria-busy={connexion.isPending}
          className={cn(
            'flex min-h-11 w-full items-center justify-center transition-opacity duration-200',
            etat === 'chargement' && 'opacity-0',
            connexion.isPending && 'pointer-events-none opacity-50',
          )}
        />
        {connexion.isPending && (
          <p role="status" className="mt-2 text-center text-[13px] font-medium text-muted-foreground">
            Connexion avec Google…
          </p>
        )}
      </div>
      {connexion.isError && <Alerte>{messageErreur(connexion.error)}</Alerte>}
      {separateur === 'apres' && <SeparateurOu />}
    </div>
  )
}
