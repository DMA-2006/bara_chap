import { ArrowsClockwise, CloudSlash } from '@phosphor-icons/react'

import { useEnLigne, useEnvois } from '@/lib/reseau'

/** Prévient quand le réseau manque ou que des envois attendent : une pastille flottante en haut. */
export function BandeauReseau() {
  const enLigne = useEnLigne()
  const enAttente = useEnvois().filter((envoi) => envoi.etat === 'en_attente').length

  if (enLigne && enAttente === 0) return null
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-50 flex justify-center px-4 lg:top-4"
    >
      <p className="flex items-center gap-2 rounded-full bg-encre/95 px-4 py-2 text-[13px] font-medium text-white shadow-flottant ring-1 ring-white/10 backdrop-blur">
        {enLigne ? (
          <ArrowsClockwise className="size-4 animate-spin" aria-hidden />
        ) : (
          <CloudSlash className="size-4" aria-hidden />
        )}
        <span>
          {enLigne ? 'Envoi en cours' : 'Hors ligne'}
          {enAttente > 0 && ` · ${enAttente} envoi${enAttente > 1 ? 's' : ''} en attente`}
        </span>
      </p>
    </div>
  )
}
