/** Le réseau par statut : d'abord les candidatures à examiner. `statut` vient de l'adresse. */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { ONGLETS_RESEAU, requeteReseau, type StatutReparateur } from '@/api/reseau-reparateurs'
import { Alerte } from '@/composants/ui/alerte'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { BadgeReparateur } from './BadgeReparateur'

export function ListeReparateurs({ statut }: { statut: StatutReparateur }) {
  const { data: reparateurs, isPending, error } = useQuery(requeteReseau(statut))

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">Réparateurs</h1>

      <nav aria-label="Statuts" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1 border-b">
          {ONGLETS_RESEAU.map((o) => (
            <li key={o.statut}>
              <Link
                to="/equipe/reparateurs"
                search={{ statut: o.statut }}
                className={cn(
                  'inline-block whitespace-nowrap border-b-2 px-3 py-2 text-sm',
                  o.statut === statut
                    ? 'border-primary font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {o.libelle}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && !reparateurs && <Alerte>{messageErreur(error)}</Alerte>}
      {reparateurs?.length === 0 && (
        <p className="rounded-lg border border-dashed bg-background p-8 text-center text-sm text-muted-foreground">
          Aucun réparateur ici.
        </p>
      )}

      {reparateurs && reparateurs.length > 0 && (
        <ul className="divide-y rounded-lg border bg-background">
          {reparateurs.map((r) => (
            <li key={r.id}>
              <Link
                to="/equipe/reparateurs/$reparateurId"
                params={{ reparateurId: r.id }}
                className="grid gap-1 p-4 hover:bg-muted/50 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.nom}</span>
                    {!r.actif && <span className="text-xs text-muted-foreground">(compte désactivé)</span>}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    {r.metiers.map((m) => METIERS[m]).join(', ')} · {r.communes.map((c) => COMMUNES[c]).join(', ')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs sm:justify-end">
                  <BadgeReparateur statut={r.statut} />
                  {r.envoye_le && statut === 'a_examiner' && (
                    <span className="text-muted-foreground">dossier envoyé le {formaterDateHeure(r.envoye_le)}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
