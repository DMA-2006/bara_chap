import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { METIERS, URGENCES } from '@/api/demandes'
import { FILES_DE_TRAVAIL, requeteFile } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

const COULEURS_URGENCE = {
  normale: 'text-muted-foreground',
  urgente: 'text-amber-700 font-medium',
  critique: 'text-red-700 font-semibold',
} as const

/** Demandes à traiter, par étape. `file` vient de l'adresse (?file=etude). */
export function FileDeTravail({ file }: { file: string }) {
  const onglet = FILES_DE_TRAVAIL.find((f) => f.cle === file) ?? FILES_DE_TRAVAIL[0]!
  const { data: demandes, isPending, error } = useQuery(requeteFile(onglet.statut))

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">Demandes</h1>

      <nav aria-label="Étapes" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-1 border-b">
          {FILES_DE_TRAVAIL.map((f) => (
            <li key={f.cle}>
              <Link
                to="/equipe"
                search={{ file: f.cle }}
                className={cn(
                  'inline-block whitespace-nowrap border-b-2 px-3 py-2 text-sm',
                  f.cle === onglet.cle
                    ? 'border-primary font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {f.libelle}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && !demandes && <Alerte>{messageErreur(error)}</Alerte>}
      {demandes?.length === 0 && (
        <p className="rounded-lg border bg-background border-dashed p-8 text-center text-sm text-muted-foreground">
          Rien dans cette file.
        </p>
      )}

      {demandes && demandes.length > 0 && (
        <ul className="divide-y rounded-lg border bg-background">
          {demandes.map((demande) => (
            <li key={demande.id}>
              <Link
                to="/equipe/demandes/$demandeId"
                params={{ demandeId: demande.id }}
                className="grid gap-1 p-4 hover:bg-muted/50 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{demande.entreprise_nom}</span>
                    <span className="text-sm text-muted-foreground">
                      · {METIERS[demande.categorie]} · {COMMUNES[demande.commune]}
                    </span>
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{demande.description}</p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs sm:justify-end">
                  <span className={COULEURS_URGENCE[demande.urgence]}>{URGENCES[demande.urgence].libelle}</span>
                  <BadgeStatut statut={demande.statut} />
                  <span className="text-muted-foreground">
                    {demande.reference} · {formaterDateHeure(demande.cree_le)}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
