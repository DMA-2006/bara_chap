import { useMutation, useQueryClient } from '@tanstack/react-query'

import { CLE_DEMANDES } from '@/api/demandes'
import { ecarterOffre, type Offre, STATUTS_OFFRE } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

const COULEURS: Readonly<Record<Offre['statut'], string>> = {
  sollicitee: 'bg-muted',
  proposee: 'bg-amber-100 text-amber-900',
  declinee: 'bg-zinc-100 text-zinc-500',
  retenue: 'bg-emerald-100 text-emerald-900',
  refusee: 'bg-zinc-100 text-zinc-500',
}

function delai(heures: number): string {
  return heures < 48 ? `${heures} h` : `${Math.round(heures / 24)} jours`
}

export function ListeOffres({
  demandeId,
  offres,
  offreChoisie,
  surChoix,
  consultationOuverte,
}: {
  demandeId: string
  offres: Offre[]
  offreChoisie: string | undefined
  surChoix?: (offreId: string) => void
  consultationOuverte: boolean
}) {
  const clientRequetes = useQueryClient()
  const ecart = useMutation({
    mutationFn: (offreId: string) => ecarterOffre(demandeId, offreId),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: [...CLE_DEMANDES, demandeId] }),
  })

  if (offres.length === 0) {
    return <p className="text-sm text-muted-foreground">Aucun réparateur consulté pour l’instant.</p>
  }
  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {offres.map((offre) => (
          <li
            key={offre.id}
            className={cn(
              'space-y-2 rounded-lg border bg-background p-3',
              offreChoisie === offre.id && 'border-primary',
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1 font-medium">{offre.reparateur_nom}</span>
              {offre.type === 'complementaire' && (
                <span className="text-xs text-muted-foreground">Travail en plus</span>
              )}
              <span
                className={cn('shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs', COULEURS[offre.statut])}
              >
                {STATUTS_OFFRE[offre.statut]}
              </span>
            </div>
            {offre.cout_total !== null ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Main-d’œuvre</dt>
                  <dd>{formaterFcfa(offre.prix_main_oeuvre ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Matériaux</dt>
                  <dd>{formaterFcfa(offre.prix_materiaux ?? 0)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Délai</dt>
                  <dd>{offre.delai_heures !== null ? delai(offre.delai_heures) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Prix client minimum</dt>
                  <dd className="font-medium">
                    {offre.prix_client_minimum != null ? formaterFcfa(offre.prix_client_minimum) : '—'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">Consulté le {formaterDateHeure(offre.sollicitee_le)}</p>
            )}
            {offre.statut === 'proposee' && (
              <div className="flex flex-wrap gap-2">
                {surChoix && (
                  <Bouton taille="petite" onClick={() => surChoix(offre.id)} disabled={offreChoisie === offre.id}>
                    {offreChoisie === offre.id ? 'Devis en préparation' : 'Préparer le devis'}
                  </Bouton>
                )}
                {consultationOuverte && (
                  <Bouton
                    taille="petite"
                    variante="discret"
                    onClick={() => ecart.mutate(offre.id)}
                    disabled={ecart.isPending}
                  >
                    Écarter
                  </Bouton>
                )}
              </div>
            )}
            {offre.statut === 'sollicitee' && consultationOuverte && (
              <Bouton
                taille="petite"
                variante="discret"
                onClick={() => ecart.mutate(offre.id)}
                disabled={ecart.isPending}
              >
                Écarter
              </Bouton>
            )}
          </li>
        ))}
      </ul>
      {ecart.isError && <Alerte>{messageErreur(ecart.error)}</Alerte>}
    </div>
  )
}
