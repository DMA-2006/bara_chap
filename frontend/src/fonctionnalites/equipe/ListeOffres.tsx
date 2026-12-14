import { useMutation, useQueryClient } from '@tanstack/react-query'
import { UsersThree } from '@phosphor-icons/react'

import { CLE_DEMANDES } from '@/api/demandes'
import { ecarterOffre, type Offre, STATUTS_OFFRE } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Avatar } from '@/composants/Avatar'
import { Bouton } from '@/composants/ui/bouton'
import { EtatVide } from '@/composants/ui/etat'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'

import { type DistanceConnue, libelleDistance } from './carte'

const TONS: Readonly<Record<Offre['statut'], TonPastille>> = {
  sollicitee: 'info',
  proposee: 'attention',
  declinee: 'neutre',
  retenue: 'succes',
  refusee: 'neutre',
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
  distances,
}: {
  demandeId: string
  offres: Offre[]
  /** Distance de chaque réparateur jusqu'au lieu, quand elle est connue (id → distance). */
  distances?: ReadonlyMap<string, DistanceConnue> | undefined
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
    return (
      <EtatVide
        icone={UsersThree}
        illustration="handshake"
        titre="Aucun réparateur consulté pour l’instant."
        texte="Consultez un ou plusieurs réparateurs pour recevoir leur prix."
        className="py-8"
      />
    )
  }
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {offres.map((offre) => (
          <li
            key={offre.id}
            className={cn(
              'space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-5',
              offreChoisie === offre.id && 'ring-2 ring-primary',
            )}
          >
            <div className="flex items-center gap-3">
              <Avatar nom={offre.reparateur_nom} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{offre.reparateur_nom}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    offre.type === 'complementaire' ? 'Travail en plus' : undefined,
                    distances?.has(offre.reparateur_id)
                      ? `à ${libelleDistance(distances.get(offre.reparateur_id)!)} du lieu`
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <Pastille ton={TONS[offre.statut]}>{STATUTS_OFFRE[offre.statut]}</Pastille>
            </div>
            {offre.cout_total !== null ? (
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-2xl bg-muted/60 px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Main-d’œuvre</dt>
                  <dd className="font-semibold tabular-nums">{formaterFcfa(offre.prix_main_oeuvre ?? 0)}</dd>
                </div>
                <div className="rounded-2xl bg-muted/60 px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Matériaux</dt>
                  <dd className="font-semibold tabular-nums">{formaterFcfa(offre.prix_materiaux ?? 0)}</dd>
                </div>
                <div className="rounded-2xl bg-muted/60 px-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Délai</dt>
                  <dd className="font-semibold">{offre.delai_heures !== null ? delai(offre.delai_heures) : '—'}</dd>
                </div>
                <div className="rounded-2xl bg-primary-doux px-3 py-2.5 text-primary-fonce">
                  <dt className="text-xs font-medium">Prix client minimum</dt>
                  <dd className="text-base font-extrabold tabular-nums">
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
