/**
 * Les tâches planifiées tournent-elles ? Le back déclare une tâche « en retard » quand elle n'a
 * pas réussi depuis une heure : le planificateur est arrêté, ou la tâche échoue.
 */
import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'

import { messageErreur } from '@/api/erreurs'
import { requeteTaches, type Tache } from '@/api/administration'
import { Alerte } from '@/composants/ui/alerte'
import { Carte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { Pastille } from '@/composants/ui/pastille'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

const RETOUR = { to: '/equipe/administration', libelle: 'Administration' } as const

export function Taches() {
  const { data: taches, isPending, isError, error } = useQuery(requeteTaches)
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <EnTetePage
        titre="Tâches planifiées"
        sousTitre="Le travail que la plateforme fait seule, en arrière-plan."
        retour={RETOUR}
      />
      {isPending ? (
        <Chargement lignes={3} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : (
        <>
          <Bilan taches={taches} />
          <ul className="space-y-3">
            {taches.map((tache) => (
              <li key={tache.nom}>
                <FicheTache tache={tache} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

function Bilan({ taches }: { taches: Tache[] }) {
  const enRetard = taches.filter((t) => t.en_retard).length
  const ok = enRetard === 0
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3.5 rounded-3xl p-4 sm:p-5',
        ok ? 'bg-succes/12 text-succes-fonce' : 'bg-destructive/10 text-erreur-fonce',
      )}
    >
      {ok ? (
        <CheckCircle className="mt-0.5 size-6 shrink-0" weight="fill" aria-hidden />
      ) : (
        <WarningCircle className="mt-0.5 size-6 shrink-0" weight="fill" aria-hidden />
      )}
      <p className="text-sm leading-relaxed">
        {ok ? (
          'Toutes les tâches ont réussi au cours de la dernière heure.'
        ) : (
          <>
            <strong>
              {enRetard} tâche{enRetard > 1 ? 's' : ''} sans réussite depuis plus d’une heure.
            </strong>{' '}
            Vérifiez que le planificateur tourne sur le serveur (<code>python -m app.cli planifier</code>) et lisez
            l’erreur ci-dessous.
          </>
        )}
      </p>
    </div>
  )
}

function FicheTache({ tache }: { tache: Tache }) {
  const jamais = !tache.debut_le
  return (
    <Carte className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold leading-snug">{tache.description}</p>
          <p className="font-mono text-xs text-muted-foreground">{tache.nom}</p>
        </div>
        {tache.en_retard ? <Pastille ton="erreur">En retard</Pastille> : <Pastille ton="succes">À l’heure</Pastille>}
      </div>
      {jamais ? (
        <p className="text-sm text-muted-foreground">N’a encore jamais tourné.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          <Donnee terme="Dernier passage" valeur={tache.debut_le ? formaterDateHeure(tache.debut_le) : '—'} />
          <Donnee
            terme="Dernière réussite"
            valeur={tache.reussie_le ? formaterDateHeure(tache.reussie_le) : 'Aucune'}
          />
          <Donnee terme="Traités" valeur={tache.traites ?? '—'} />
          <Donnee terme="Échecs" valeur={tache.echecs ?? '—'} alerte={Boolean(tache.echecs)} />
        </dl>
      )}
      {tache.erreur && (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 font-mono text-xs break-words text-erreur-fonce">
          {tache.erreur}
        </p>
      )}
    </Carte>
  )
}

function Donnee({ terme, valeur, alerte = false }: { terme: string; valeur: string | number; alerte?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{terme}</dt>
      <dd className={cn('font-medium tabular-nums', alerte && 'text-destructive')}>{valeur}</dd>
    </div>
  )
}
