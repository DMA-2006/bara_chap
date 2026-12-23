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
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-50 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-encre p-2.5 pl-4 text-white shadow-flottant ring-1 ring-white/10 lg:bottom-6"
    >
      <p className="flex-1 text-sm">Une nouvelle version est disponible.</p>
      <Bouton
        taille="petite"
        variante="discret"
        className="text-white hover:bg-white/10"
        onClick={() => setMiseAJourPrete(false)}
      >
        Plus tard
      </Bouton>
      <Bouton taille="petite" onClick={() => void updateServiceWorker(true)}>
        Recharger
      </Bouton>
    </div>
  )
}
