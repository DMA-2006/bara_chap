/**
 * Les devis d'une demande, côté client : accepter ou refuser, puis l'acompte à verser.
 *
 * Accepter engage l'entreprise : on fait confirmer le montant avant d'envoyer. L'acompte se
 * paie hors de l'application (Mobile Money, virement) ; BARA'CHAP l'enregistre, puis programme
 * le réparateur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, FileText } from 'lucide-react'
import { useState } from 'react'

import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import {
  accepterDevis,
  type DevisClient,
  type PaiementClient,
  refuserDevis,
  requeteDevisClient,
  requetePaiementsClient,
  sommeVersee,
} from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

const ISSUES: Readonly<Partial<Record<DevisClient['statut'], string>>> = {
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré sans réponse',
  annule: 'Annulé',
  retire: 'Retiré par BARA’CHAP pour être corrigé',
}

function DevisAExaminer({ demandeId, devis }: { demandeId: string; devis: DevisClient }) {
  const clientRequetes = useQueryClient()
  const [etape, setEtape] = useState<'choix' | 'accord' | 'refus'>('choix')
  const [motif, setMotif] = useState('')
  const relire = () => clientRequetes.invalidateQueries({ queryKey: [...CLE_DEMANDES] })
  const accord = useMutation({ mutationFn: () => accepterDevis(demandeId, devis.id), onSuccess: relire })
  const refus = useMutation({ mutationFn: () => refuserDevis(demandeId, devis.id, motif.trim()), onSuccess: relire })
  const complement = devis.type === 'complementaire'

  return (
    <div className="space-y-4 rounded-lg border-2 border-primary bg-background p-4">
      <div className="flex items-start gap-3">
        <FileText className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <h3 className="font-semibold">{complement ? 'Travail en plus à accepter' : 'Votre devis'}</h3>
          {devis.objet && <p className="whitespace-pre-wrap text-sm">{devis.objet}</p>}
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md bg-muted/60 p-3">
          <dt className="text-sm text-muted-foreground">Prix{complement ? ' du travail en plus' : ''}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{formaterFcfa(devis.prix_client)}</dd>
        </div>
        {devis.acompte > 0 && (
          <div className="rounded-md bg-muted/60 p-3">
            <dt className="text-sm text-muted-foreground">Acompte à verser à l’accord</dt>
            <dd className="text-2xl font-semibold tabular-nums">{formaterFcfa(devis.acompte)}</dd>
          </div>
        )}
      </dl>
      <p className="text-sm text-muted-foreground">
        {devis.mention}. Valable jusqu’au {formaterDateHeure(devis.expire_le)}.
      </p>

      {etape === 'choix' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Bouton className="sm:flex-1" onClick={() => setEtape('accord')}>
            Accepter le devis
          </Bouton>
          <Bouton variante="contour" className="sm:flex-1" onClick={() => setEtape('refus')}>
            Refuser
          </Bouton>
        </div>
      )}

      {etape === 'accord' && (
        <div className="space-y-3 rounded-md border bg-background p-3">
          <p className="text-sm">
            Vous acceptez ce devis de <strong>{formaterFcfa(devis.prix_client)}</strong>
            {devis.acompte > 0 && (
              <>
                {' '}
                et vous vous engagez à verser un acompte de <strong>{formaterFcfa(devis.acompte)}</strong>
              </>
            )}
            .
          </p>
          {accord.isError && <Alerte>{messageErreur(accord.error)}</Alerte>}
          <div className="flex flex-wrap gap-2">
            <Bouton onClick={() => accord.mutate()} disabled={accord.isPending}>
              {accord.isPending ? 'Envoi…' : 'Je confirme'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')} disabled={accord.isPending}>
              Retour
            </Bouton>
          </div>
        </div>
      )}

      {etape === 'refus' && (
        <div className="space-y-3 rounded-md border bg-background p-3">
          <ZoneTexte
            libelle="Pourquoi ? (facultatif)"
            aide="Trop cher, délai, autre solution trouvée… Cela nous aide à vous proposer mieux."
            rows={2}
            maxLength={500}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
          {refus.isError && <Alerte>{messageErreur(refus.error)}</Alerte>}
          <div className="flex flex-wrap gap-2">
            <Bouton variante="danger" onClick={() => refus.mutate()} disabled={refus.isPending}>
              {refus.isPending ? 'Envoi…' : 'Refuser le devis'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')} disabled={refus.isPending}>
              Retour
            </Bouton>
          </div>
        </div>
      )}
    </div>
  )
}

function AcompteAttendu({ devis, verse }: { devis: DevisClient; verse: number }) {
  const reste = Math.max(0, devis.acompte - verse)
  return (
    <div className="space-y-2 rounded-lg border bg-background p-4">
      <p className="flex items-center gap-2 font-semibold">
        <CircleCheck className="size-5 text-emerald-600" aria-hidden />
        Devis accepté{devis.repondu_le && ` le ${formaterDateHeure(devis.repondu_le)}`}
      </p>
      <p className="text-sm">
        Prochaine étape : verser l’acompte de <strong>{formaterFcfa(reste)}</strong>
        {verse > 0 && ` (déjà reçu : ${formaterFcfa(verse)})`}. BARA’CHAP vous contacte pour le paiement par Mobile
        Money ou virement, puis programme le réparateur dès réception.
      </p>
    </div>
  )
}

function Paiements({ paiements }: { paiements: PaiementClient[] }) {
  return (
    <ul className="divide-y rounded-lg border bg-background text-sm">
      {paiements.map((p) => (
        <li key={p.id} className="flex flex-wrap justify-between gap-2 p-3">
          <span>
            {OBJETS_PAIEMENT[p.objet]} · {MOYENS_PAIEMENT[p.moyen]}
            <span className="block text-xs text-muted-foreground">
              {formaterDateHeure(p.cree_le)} · réf. {p.reference_externe}
            </span>
          </span>
          <strong className="tabular-nums">{formaterFcfa(p.montant)}</strong>
        </li>
      ))}
    </ul>
  )
}

export function SectionDevis({ demandeId, statut }: { demandeId: string; statut: Statut }) {
  const { data: devis = [] } = useQuery(requeteDevisClient(demandeId))
  const { data: paiements = [] } = useQuery(requetePaiementsClient(demandeId))
  if (devis.length === 0 && paiements.length === 0) return null

  const enAttente = devis.filter((d) => d.statut === 'envoye')
  const accordInitial = devis.find((d) => d.type === 'initial' && d.statut === 'accepte')
  const anciens = devis.filter((d) => d.statut !== 'envoye').reverse()

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Devis et paiements</h2>
      {enAttente.map((d) => (
        <DevisAExaminer key={d.id} demandeId={demandeId} devis={d} />
      ))}
      {accordInitial && statut === 'DEVIS_ENVOYE' && (
        <AcompteAttendu devis={accordInitial} verse={sommeVersee(paiements)} />
      )}
      {anciens.length > 0 && (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {anciens.map((d) => (
            <li key={d.id}>
              {d.type === 'complementaire' ? 'Travail en plus' : 'Devis'} de {formaterFcfa(d.prix_client)} du{' '}
              {formaterDateHeure(d.cree_le)} · {ISSUES[d.statut] ?? d.statut}
            </li>
          ))}
        </ul>
      )}
      {paiements.length > 0 && <Paiements paiements={paiements} />}
    </section>
  )
}
