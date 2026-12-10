import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { annulerDemande, CLE_DEMANDES, type Statut } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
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
      <Bouton variante="discret" className="text-destructive" onClick={() => setOuvert(true)}>
        Annuler la demande
      </Bouton>
    )
  }
  return (
    <div className="space-y-3 rounded-lg border bg-background border-destructive/40 p-4">
      <p className="font-medium">Annuler cette demande ?</p>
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
      <div className="flex gap-2">
        <Bouton variante="danger" onClick={() => annulation.mutate()} disabled={annulation.isPending}>
          {annulation.isPending ? 'Annulation…' : 'Confirmer l’annulation'}
        </Bouton>
        <Bouton variante="discret" onClick={() => setOuvert(false)}>
          Garder la demande
        </Bouton>
      </div>
    </div>
  )
}
