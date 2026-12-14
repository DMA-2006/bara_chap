/**
 * L'invitation à installer l'application (PWA). Chrome et Edge la proposent par l'événement
 * `beforeinstallprompt`, qu'on garde pour l'ouvrir depuis un bouton ; Safari ne la propose pas
 * (on y passe par « Partager → Sur l'écran d'accueil »).
 */
import { useSyncExternalStore } from 'react'

type InvitationInstallation = Event & { prompt: () => Promise<void> }

let invitation: InvitationInstallation | null = null
const abonnes = new Set<() => void>()

function prevenir() {
  for (const abonne of abonnes) abonne()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (evenement) => {
    evenement.preventDefault()
    invitation = evenement as InvitationInstallation
    prevenir()
  })
  window.addEventListener('appinstalled', () => {
    invitation = null
    prevenir()
  })
}

function abonner(rappel: () => void) {
  abonnes.add(rappel)
  return () => abonnes.delete(rappel)
}

export type EtatInstallation = 'installee' | 'proposable' | 'manuelle'

function etat(): EtatInstallation {
  if (window.matchMedia('(display-mode: standalone)').matches) return 'installee'
  return invitation ? 'proposable' : 'manuelle'
}

export function useInstallation(): EtatInstallation {
  return useSyncExternalStore(abonner, etat, () => 'manuelle')
}

export async function proposerInstallation(): Promise<void> {
  const courante = invitation
  if (!courante) return
  invitation = null
  prevenir()
  await courante.prompt()
}
