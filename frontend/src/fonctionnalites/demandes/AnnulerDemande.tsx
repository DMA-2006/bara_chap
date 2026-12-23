import { useMutation, useQueryClient } from '@tanstack/react-query'
import { XCircle } from '@phosphor-icons/react'
import { useState } from 'react'

import { annulerDemande, CLE_DEMANDES, type Statut } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { ZoneTexte } from '@/composants/ui/zone-texte'

/** Annulation en ligne : elle peut entraîner des frais, on ne la diffère pas. */
export function AnnulerDemande({ demandeId, statut }: { demandeId: string; statut: Statut }) {
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const clientRequetes = useQueryClient()
  const annulation = useMutation({
    mutationFn: () => annulerDemande(demandeId, motif.trim() || undefined),
    onSuccess: async () => {
      setOuvert(false)
      await clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
    },
  })

  if (!ouvert) {
    return (
      <div className="border-t pt-6">
        <Bouton variante="contour" className="w-full text-destructive sm:w-fit" onClick={() => setOuvert(true)}>
          <XCircle className="size-4" aria-hidden />
          Annuler la demande
        </Bouton>
      </div>
    )
  }
  return (
    <Carte className="space-y-4 ring-2 ring-destructive/30">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
          <XCircle className="size-5" aria-hidden />
        </span>
        <p className="font-bold">Annuler cette demande ?</p>
      </div>
      {statut === 'AFFECTEE' && (
        <Alerte>
          Un réparateur est déjà programmé : des frais de déplacement et les matériaux déjà achetés pourront vous être
          facturés.
        </Alerte>
      )}
      {statut === 'ACCEPTEE' && (
        <p className="text-sm text-muted-foreground">Un acompte déjà versé vous sera remboursé.</p>
      )}
      <ZoneTexte
        libelle="Motif (facultatif)"
        rows={2}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
      />
      {annulation.isError && <Alerte>{messageErreur(annulation.error)}</Alerte>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton variante="danger" onClick={() => annulation.mutate()} disabled={annulation.isPending}>
          {annulation.isPending ? 'Annulation…' : 'Confirmer l’annulation'}
        </Bouton>
        <Bouton variante="discret" onClick={() => setOuvert(false)}>
          Garder la demande
        </Bouton>
      </div>
    </Carte>
  )
}
