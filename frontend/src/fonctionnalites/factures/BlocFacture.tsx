/**
 * La facture dans une demande : une carte qui l'ouvre (client et équipe), ou, côté équipe, le
 * bouton « Générer la facture » sur un travail validé (administrateur seulement). Émettre
 * engage : on confirme le total (somme des devis acceptés) avant d'envoyer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CaretRight, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'

import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { emettreFacture, type Facture, requeteFacture, STATUTS_FACTURABLES, STATUTS_FACTURE } from '@/api/factures'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Pastille } from '@/composants/ui/pastille'
import { Montant } from '@/fonctionnalites/finances/elements'

type Espace = 'client' | 'equipe'

function CarteFacture({ facture, espace }: { facture: Facture; espace: Espace }) {
  const { libelle, ton } = STATUTS_FACTURE[facture.statut]
  const lien =
    espace === 'client'
      ? ({ to: '/client/factures/$demandeId', params: { demandeId: facture.demande_id } } as const)
      : ({ to: '/equipe/factures/$demandeId', params: { demandeId: facture.demande_id } } as const)
  return (
    <Link
      {...lien}
      className="group flex animate-apparition items-center gap-3.5 rounded-2xl bg-card p-4 shadow-carte transition-colors hover:bg-muted/40 sm:p-5"
    >
      <TuileIcone icone={Receipt} teinte="indigo" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">Facture {facture.numero}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <Montant valeur={facture.montant} className="text-sm" />
          <Pastille ton={ton}>{libelle}</Pastille>
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-semibold text-primary">
        Voir
        <CaretRight className="size-4 transition-transform group-hover:translate-x-0.5" weight="bold" aria-hidden />
      </span>
    </Link>
  )
}

function GenererFacture({ demandeId, total }: { demandeId: string; total: number }) {
  const clientRequetes = useQueryClient()
  const naviguer = useNavigate()
  const [confirmer, setConfirmer] = useState(false)
  const emission = useMutation({
    mutationFn: () => emettreFacture(demandeId),
    onSuccess: async (facture) => {
      clientRequetes.setQueryData(requeteFacture(demandeId).queryKey, facture)
      await clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
      void clientRequetes.invalidateQueries({ queryKey: ['factures'] })
      await naviguer({ to: '/equipe/factures/$demandeId', params: { demandeId } })
    },
  })

  return (
    <Carte className="space-y-4">
      <div className="flex items-center gap-3.5">
        <TuileIcone icone={Receipt} teinte="indigo" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Travail validé</p>
          <p className="text-sm text-muted-foreground">
            À facturer : <Montant valeur={total} className="text-foreground" />
          </p>
        </div>
      </div>
      {confirmer ? (
        <div className="space-y-3 rounded-2xl bg-muted/70 p-4">
          <p className="text-sm">
            La facture sera numérotée et ne pourra plus être modifiée. Total : <Montant valeur={total} />.
          </p>
          {emission.isError && <Alerte>{messageErreur(emission.error)}</Alerte>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Bouton onClick={() => emission.mutate()} disabled={emission.isPending}>
              {emission.isPending ? 'Émission…' : 'Émettre la facture'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setConfirmer(false)} disabled={emission.isPending}>
              Retour
            </Bouton>
          </div>
        </div>
      ) : (
        <Bouton className="w-full sm:w-auto" onClick={() => setConfirmer(true)}>
          <Receipt className="size-5" weight="fill" aria-hidden />
          Générer la facture
        </Bouton>
      )}
    </Carte>
  )
}

/**
 * `total` : la somme des devis acceptés (côté équipe), pour la confirmation.
 * Rien n'est affiché avant la validation des travaux.
 */
export function BlocFacture({
  demandeId,
  statut,
  espace,
  admin = false,
  total = 0,
}: {
  demandeId: string
  statut: Statut
  espace: Espace
  admin?: boolean
  total?: number
}) {
  const facturable = STATUTS_FACTURABLES.has(statut)
  const { data: facture, isPending } = useQuery({ ...requeteFacture(demandeId), enabled: facturable })
  if (!facturable || isPending) return null
  if (facture) return <CarteFacture facture={facture} espace={espace} />
  if (statut !== 'VALIDEE') return null
  if (espace === 'equipe' && admin && total > 0) return <GenererFacture demandeId={demandeId} total={total} />
  return (
    <p className="flex items-center gap-2.5 px-1 text-sm text-muted-foreground">
      <Receipt className="size-4 shrink-0" weight="bold" aria-hidden />
      {espace === 'client' ? 'Votre facture arrive bientôt.' : 'Facture à émettre par un administrateur.'}
    </p>
  )
}
