import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { CLE_DEMANDES } from '@/api/demandes'
import { type Devis, pourcentage, retirerDevis, STATUTS_DEVIS } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

const TONS: Partial<Record<Devis['statut'], TonPastille>> = {
  envoye: 'attention',
  accepte: 'succes',
  refuse: 'erreur',
}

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
    <div className="space-y-3 border-t pt-3">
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
    <ul className="space-y-3">
      {[...devis].reverse().map((d) => (
        <li key={d.id} className="space-y-3 rounded-3xl bg-card p-4 text-sm shadow-carte sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-2xl font-extrabold tabular-nums tracking-tight">{formaterFcfa(d.prix_client)}</p>
              <p className="font-semibold text-muted-foreground">{d.reparateur_nom}</p>
            </div>
            <Pastille ton={TONS[d.statut] ?? 'neutre'}>{STATUTS_DEVIS[d.statut]}</Pastille>
          </div>
          <p className="text-muted-foreground">
            Marge {formaterFcfa(d.marge)} ({pourcentage(d.taux_marge)}) · acompte {formaterFcfa(d.acompte)} · envoyé le{' '}
            {formaterDateHeure(d.cree_le)}
            {d.statut === 'envoye' && ` · expire le ${formaterDateHeure(d.expire_le)}`}
          </p>
          {(d.derogation_motif || d.refus_motif || d.retrait_motif) && (
            <div className="space-y-1 rounded-2xl bg-muted/60 px-3.5 py-2.5">
              {d.derogation_motif && <p>Dérogation : {d.derogation_motif}</p>}
              {d.refus_motif && <p>Motif du refus : {d.refus_motif}</p>}
              {d.retrait_motif && <p>Motif du retrait : {d.retrait_motif}</p>}
            </div>
          )}
          {d.statut === 'envoye' && <RetirerDevis demandeId={demandeId} devis={d} />}
        </li>
      ))}
    </ul>
  )
}
