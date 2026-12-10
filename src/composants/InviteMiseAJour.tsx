import { useRegisterSW } from 'virtual:pwa-register/react'

import { Bouton } from '@/composants/ui/bouton'

const UNE_HEURE = 60 * 60_000

/** Propose de recharger quand une nouvelle version est prête, sans l'imposer. */
export function InviteMiseAJour() {
  const {
    needRefresh: [miseAJourPrete, setMiseAJourPrete],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, enregistrement) {
      // Une PWA restée ouverte des jours vérifie quand même les nouvelles versions.
      if (enregistrement) setInterval(() => void enregistrement.update(), UNE_HEURE)
    },
  })

  if (!miseAJourPrete) return null
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-lg border bg-card p-3 shadow-lg"
    >
      <p className="flex-1 text-sm">Une nouvelle version est disponible.</p>
      <Bouton taille="petite" variante="discret" onClick={() => setMiseAJourPrete(false)}>
        Plus tard
      </Bouton>
      <Bouton taille="petite" onClick={() => void updateServiceWorker(true)}>
        Recharger
      </Bouton>
    </div>
  )
}
