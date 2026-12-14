import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { CLE_DEMANDES } from '@/api/demandes'
import { type Devis, pourcentage, retirerDevis, STATUTS_DEVIS } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

function RetirerDevis({ demandeId, devis }: { demandeId: string; devis: Devis }) {
  const clientRequetes = useQueryClient()
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const retrait = useMutation({
    mutationFn: () => retirerDevis(demandeId, devis.id, motif.trim()),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES }),
  })

  if (!ouvert) {
    return (
      <Bouton taille="petite" variante="discret" onClick={() => setOuvert(true)}>
        Retirer pour corriger
      </Bouton>
    )
  }
  return (
    <div className="space-y-2">
      <ZoneTexte
        libelle="Motif du retrait"
        rows={2}
        maxLength={500}
        value={motif}
        onChange={(e) => setMotif(e.target.value)}
      />
      {retrait.isError && <Alerte>{messageErreur(retrait.error)}</Alerte>}
      <div className="flex gap-2">
        <Bouton
          taille="petite"
          variante="danger"
          onClick={() => retrait.mutate()}
          disabled={!motif.trim() || retrait.isPending}
        >
          Retirer le devis
        </Bouton>
        <Bouton taille="petite" variante="discret" onClick={() => setOuvert(false)}>
          Garder
        </Bouton>
      </div>
    </div>
  )
}

export function HistoriqueDevis({ demandeId, devis }: { demandeId: string; devis: Devis[] }) {
  if (devis.length === 0) return null
  return (
    <ul className="space-y-2">
      {[...devis].reverse().map((d) => (
        <li key={d.id} className="space-y-2 rounded-lg border bg-background p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              {formaterFcfa(d.prix_client)} · {d.reparateur_nom}
            </span>
            <span className="text-xs text-muted-foreground">{STATUTS_DEVIS[d.statut]}</span>
          </div>
          <p className="text-muted-foreground">
            Marge {formaterFcfa(d.marge)} ({pourcentage(d.taux_marge)}) · acompte {formaterFcfa(d.acompte)} · envoyé le{' '}
            {formaterDateHeure(d.cree_le)}
            {d.statut === 'envoye' && ` · expire le ${formaterDateHeure(d.expire_le)}`}
          </p>
          {d.derogation_motif && <p>Dérogation : {d.derogation_motif}</p>}
          {d.refus_motif && <p>Motif du refus : {d.refus_motif}</p>}
          {d.retrait_motif && <p>Motif du retrait : {d.retrait_motif}</p>}
          {d.statut === 'envoye' && <RetirerDevis demandeId={demandeId} devis={d} />}
        </li>
      ))}
    </ul>
  )
}
