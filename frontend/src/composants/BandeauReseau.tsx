import { CloudOff, RefreshCw } from 'lucide-react'

import { useEnLigne, useEnvois } from '@/lib/reseau'

/** Prévient quand le réseau manque ou que des envois attendent. */
export function BandeauReseau() {
  const enLigne = useEnLigne()
  const enAttente = useEnvois().filter((envoi) => envoi.etat === 'en_attente').length

  if (enLigne && enAttente === 0) return null
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 flex items-center gap-2 bg-foreground px-4 py-2 text-sm text-background"
    >
      {enLigne ? (
        <RefreshCw className="size-4 animate-spin" aria-hidden />
      ) : (
        <CloudOff className="size-4" aria-hidden />
      )}
      <span>
        {enLigne ? 'Envoi en cours' : 'Hors ligne'}
        {enAttente > 0 && ` · ${enAttente} envoi${enAttente > 1 ? 's' : ''} en attente`}
      </span>
    </div>
  )
}
