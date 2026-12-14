import { Clock, Warning, X } from '@phosphor-icons/react'

import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'
import { cn } from '@/lib/utils'

/** Envois de ce téléphone qui ne sont pas encore arrivés, ou que le serveur a refusés. */
export function EnvoisEnAttente({ envois }: { envois: Envoi[] }) {
  if (envois.length === 0) return null
  return (
    <ul className="space-y-2">
      {envois.map((envoi) => {
        const refuse = envoi.etat === 'refuse'
        return (
          <li
            key={envoi.cle_envoi}
            className={cn(
              'flex items-start gap-3 rounded-2xl border-2 border-dashed px-4 py-3 text-sm',
              refuse ? 'border-destructive/30 bg-destructive/5' : 'border-primary/20 bg-primary-doux/40',
            )}
          >
            {refuse ? (
              <Warning className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            ) : (
              <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {envoi.libelle} · {refuse ? 'refusé' : 'en attente d’envoi'}
              </p>
              {refuse && <p className="text-destructive">{envoi.erreur?.message}</p>}
            </div>
            {refuse && (
              <button
                type="button"
                onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}
                aria-label={`Retirer : ${envoi.libelle}`}
                className="rounded-full p-1.5 hover:bg-card"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
