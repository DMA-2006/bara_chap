import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import { requetePaiements } from '@/api/reparateur'
import { Alerte } from '@/composants/ui/alerte'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

export function MesPaiements() {
  const { data, isPending, error } = useQuery(requetePaiements)
  const total = data?.a_recevoir.reduce((somme, ligne) => somme + ligne.reste, 0) ?? 0

  return (
    <section className="space-y-6">
      <Link
        to="/reparateur"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Accueil
      </Link>
      <h1 className="text-xl font-semibold">Mes paiements</h1>
      {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

      {data && (
        <>
          <div className="rounded-lg border bg-background p-4">
            <p className="text-sm text-muted-foreground">Reste à recevoir</p>
            <p className="text-2xl font-semibold tabular-nums">{formaterFcfa(total)}</p>
            {data.solde_retenues > 0 && (
              <p className="text-sm text-muted-foreground">Retenues en cours : {formaterFcfa(data.solde_retenues)}</p>
            )}
          </div>

          {data.a_recevoir.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Par mission</h2>
              <ul className="divide-y rounded-lg border bg-background text-sm">
                {data.a_recevoir.map((ligne) => (
                  <li key={ligne.demande_id} className="flex flex-wrap justify-between gap-2 p-3">
                    <span>{ligne.reference}</span>
                    <span className="tabular-nums text-muted-foreground">
                      dû {formaterFcfa(ligne.du)} · payé {formaterFcfa(ligne.paye)}
                      {ligne.retenu > 0 && ` · retenu ${formaterFcfa(ligne.retenu)}`} ·{' '}
                      <strong className="text-foreground">reste {formaterFcfa(ligne.reste)}</strong>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="space-y-2">
            <h2 className="font-semibold">Paiements reçus</h2>
            {data.paiements.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun paiement pour l’instant.</p>
            ) : (
              <ul className="divide-y rounded-lg border bg-background text-sm">
                {data.paiements.map((paiement) => (
                  <li key={paiement.id} className="flex flex-wrap justify-between gap-2 p-3">
                    <span>
                      {OBJETS_PAIEMENT[paiement.objet]} · {paiement.reference}
                      <span className="block text-xs text-muted-foreground">
                        {MOYENS_PAIEMENT[paiement.moyen]} · {formaterDateHeure(paiement.cree_le)} · réf.{' '}
                        {paiement.reference_externe}
                      </span>
                    </span>
                    <strong className="tabular-nums">{formaterFcfa(paiement.montant)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {data.retenues.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-semibold">Retenues</h2>
              <ul className="divide-y rounded-lg border bg-background text-sm">
                {data.retenues.map((retenue, index) => (
                  <li key={`${retenue.reference}-${index}`} className="flex flex-wrap justify-between gap-2 p-3">
                    <span>
                      {retenue.reference} · {retenue.motif}
                      <span className="block text-xs text-muted-foreground">{formaterDateHeure(retenue.cree_le)}</span>
                    </span>
                    <strong className="tabular-nums">−{formaterFcfa(retenue.montant)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </section>
  )
}
