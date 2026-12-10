import { Clock, TriangleAlert, X } from 'lucide-react'

import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'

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
            className="flex items-start gap-2 rounded-md border border-dashed px-3 py-2 text-sm"
          >
            {refuse ? (
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            ) : (
              <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            )}
            <div className="flex-1">
              <p>
                {envoi.libelle} · {refuse ? 'refusé' : 'en attente d’envoi'}
              </p>
              {refuse && <p className="text-destructive">{envoi.erreur?.message}</p>}
            </div>
            {refuse && (
              <button
                type="button"
                onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}
                aria-label={`Retirer : ${envoi.libelle}`}
                className="rounded p-1 hover:bg-muted"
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
