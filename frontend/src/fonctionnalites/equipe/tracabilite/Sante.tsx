/**
 * La santé de l'API, en mots simples : tout va bien ou pas, la vitesse, puis les routes lentes
 * et celles qui échouent. Les chiffres couvrent la période depuis le dernier redémarrage.
 */
import { CheckCircle, Database, Gauge, Timer, WarningCircle } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'

import { messageErreur } from '@/api/erreurs'
import { requeteSante, type Sante as DonneesSante } from '@/api/tracabilite'
import { Alerte } from '@/composants/ui/alerte'
import { Carte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { LENT_MS, problemesSante } from './phrases'
import { RoutesApi } from './RoutesApi'

const RETOUR = { to: '/equipe/administration', libelle: 'Administration' } as const

export function Sante() {
  const { data, isPending, isError, error } = useQuery(requeteSante)
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <EnTetePage titre="Santé technique" sousTitre="Le serveur répond-il vite et sans erreur ?" retour={RETOUR} />
      {isPending ? (
        <Chargement lignes={4} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : (
        <>
          <Verdict sante={data} />
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Chiffre icone={Gauge} terme="Requêtes" valeur={data.requetes.toLocaleString('fr-FR')} />
            <Chiffre icone={Timer} terme="Réponse habituelle" valeur={`${Math.round(data.p50_ms)} ms`} />
            <Chiffre
              icone={Timer}
              terme="Les plus lentes"
              valeur={`${Math.round(data.p95_ms)} ms`}
              alerte={data.p95_ms > LENT_MS}
            />
            <Chiffre
              icone={Database}
              terme="Base de données"
              valeur={`${Math.round(data.base_ms)} ms`}
              alerte={!data.base_ok}
            />
          </dl>
          <p className="text-xs text-muted-foreground">
            Depuis le démarrage du {formaterDateHeure(data.demarre_le)} · {data.refus_client} refus (droits, saisies
            invalides) · actualisé toutes les 15 s.
          </p>
          <RoutesApi
            titre="Routes en erreur"
            description="Les routes qui ont répondu par une erreur du serveur."
            routes={data.routes_en_erreur}
            erreurs
          />
          <RoutesApi
            titre="Les routes les plus lentes"
            description="Cliquez sur une route pour voir le détail de ses temps de réponse."
            routes={data.routes_lentes}
          />
        </>
      )}
    </div>
  )
}

function Verdict({ sante }: { sante: DonneesSante }) {
  const problemes = problemesSante(sante)
  const ok = problemes.length === 0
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
      <div className="text-sm leading-relaxed">
        <p className="font-semibold">{ok ? 'Tout fonctionne normalement.' : 'À surveiller'}</p>
        {!ok && (
          <ul className="list-disc pl-4">
            {problemes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function Chiffre({
  icone: Icone,
  terme,
  valeur,
  alerte = false,
}: {
  icone: typeof Gauge
  terme: string
  valeur: string
  alerte?: boolean
}) {
  return (
    <Carte className="space-y-1 p-4">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icone className="size-4" aria-hidden /> {terme}
      </dt>
      <dd className={cn('text-xl font-bold tabular-nums', alerte && 'text-destructive')}>{valeur}</dd>
    </Carte>
  )
}
