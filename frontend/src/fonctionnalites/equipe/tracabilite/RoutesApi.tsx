/**
 * Les routes mesurées, présentées comme une documentation d'API (façon /docs de FastAPI, en
 * plus soigné) : regroupées par section (`/admin`, `/demandes`…), chaque route avec sa méthode
 * en couleur et ses paramètres `{…}` mis en valeur, sa vitesse en mots ; un clic déplie le
 * détail (appels, réponse habituelle, plus lente, erreurs).
 */
import { CaretRight } from '@phosphor-icons/react'

import type { Sante } from '@/api/tracabilite'
import { cn } from '@/lib/utils'

import { decouperRoute, LENT_MS, vitesse } from './phrases'

type Mesure = Sante['routes_lentes'][number]

/** Les couleurs habituelles des méthodes HTTP, comme dans Swagger. */
const METHODES: Record<string, { fond: string; texte: string; bord: string }> = {
  GET: { fond: 'bg-[#E8F1FF]', texte: 'text-[#0B5CD5]', bord: 'border-l-[#0B5CD5]' },
  POST: { fond: 'bg-[#E6F7EE]', texte: 'text-[#0E8A4A]', bord: 'border-l-[#0E8A4A]' },
  PUT: { fond: 'bg-[#FFF3E0]', texte: 'text-[#C25E00]', bord: 'border-l-[#C25E00]' },
  PATCH: { fond: 'bg-[#E3F6F5]', texte: 'text-[#08827A]', bord: 'border-l-[#08827A]' },
  DELETE: { fond: 'bg-[#FDE8E8]', texte: 'text-[#C81E1E]', bord: 'border-l-[#C81E1E]' },
}
const AUTRE = { fond: 'bg-muted', texte: 'text-muted-foreground', bord: 'border-l-border' }

/** Le chemin, avec les paramètres `{…}` en couleur. */
function Chemin({ chemin }: { chemin: string }) {
  return (
    <code className="min-w-0 flex-1 font-mono text-[13px] font-semibold break-all text-foreground sm:truncate sm:break-normal">
      {chemin.split(/(\{[^}]+\})/).map((morceau, i) =>
        morceau.startsWith('{') ? (
          <span key={i} className="rounded bg-primary/8 px-0.5 font-medium text-primary">
            {morceau}
          </span>
        ) : (
          <span key={i}>{morceau}</span>
        ),
      )}
    </code>
  )
}

function LigneRoute({ mesure, erreurs }: { mesure: Mesure; erreurs: boolean }) {
  const { methode, chemin } = decouperRoute(mesure.route)
  const style = METHODES[methode] ?? AUTRE
  const lente = vitesse(mesure.p95_ms)
  return (
    <li>
      <details
        className={cn(
          'group overflow-hidden rounded-xl border border-l-4 border-border/70 bg-card transition-shadow open:shadow-carte',
          style.bord,
        )}
      >
        <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-2.5 select-none hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <span
            className={cn(
              'inline-flex h-7 w-16 shrink-0 items-center justify-center rounded-md font-mono text-[12px] font-bold tracking-wide',
              style.fond,
              style.texte,
            )}
          >
            {methode || '—'}
          </span>
          <Chemin chemin={chemin} />
          <span className="ml-auto flex shrink-0 items-center gap-2">
            {erreurs ? (
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[12px] font-semibold text-erreur-fonce tabular-nums">
                {mesure.erreurs} erreur{mesure.erreurs > 1 ? 's' : ''}
              </span>
            ) : (
              <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold tabular-nums', lente.classe)}>
                {lente.mot} · {Math.round(mesure.p95_ms)} ms
              </span>
            )}
            <CaretRight
              className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
              weight="bold"
              aria-hidden
            />
          </span>
        </summary>
        <dl className="grid grid-cols-2 gap-px border-t border-border/70 bg-border/70 sm:grid-cols-4">
          <Detail terme="Appels" valeur={mesure.requetes.toLocaleString('fr-FR')} />
          <Detail terme="Réponse habituelle" valeur={`${Math.round(mesure.p50_ms)} ms`} />
          <Detail terme="Les plus lentes" valeur={`${Math.round(mesure.p95_ms)} ms`} alerte={mesure.p95_ms > LENT_MS} />
          <Detail terme="Erreurs" valeur={String(mesure.erreurs)} alerte={mesure.erreurs > 0} />
        </dl>
      </details>
    </li>
  )
}

function Detail({ terme, valeur, alerte = false }: { terme: string; valeur: string; alerte?: boolean }) {
  return (
    <div className="bg-muted/30 px-3 py-2.5">
      <dt className="text-[11px] font-medium text-muted-foreground">{terme}</dt>
      <dd className={cn('text-[15px] font-bold tabular-nums', alerte && 'text-destructive')}>{valeur}</dd>
    </div>
  )
}

export function RoutesApi({
  titre,
  description,
  routes,
  erreurs = false,
}: {
  titre: string
  description: string
  routes: readonly Mesure[]
  erreurs?: boolean
}) {
  if (routes.length === 0) return null
  const sections = new Map<string, Mesure[]>()
  for (const mesure of routes) {
    const { section } = decouperRoute(mesure.route)
    sections.set(section, [...(sections.get(section) ?? []), mesure])
  }
  return (
    <section aria-labelledby={`routes-${titre}`} className="space-y-4">
      <div>
        <h2 id={`routes-${titre}`} className="text-lg font-bold tracking-tight">
          {titre}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {[...sections].map(([section, mesures]) => (
        <div key={section} className="space-y-2">
          <h3 className="flex items-baseline gap-2 border-b border-border pb-1.5">
            <span className="font-mono text-[15px] font-bold">
              {section === 'autres' ? 'Autres adresses' : `/${section}`}
            </span>
            <span className="text-xs text-muted-foreground">
              {mesures.length} route{mesures.length > 1 ? 's' : ''}
            </span>
          </h3>
          <ul className="space-y-2">
            {mesures.map((mesure) => (
              <LigneRoute key={mesure.route} mesure={mesure} erreurs={erreurs} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
