/**
 * Les devis d'une demande, côté client : accepter ou refuser, puis l'acompte à verser.
 *
 * Accepter engage l'entreprise : on fait confirmer le montant avant d'envoyer, puis, si le
 * compte a un code secret, on le demande sur le pavé à 4 chiffres. L'acompte se
 * paie hors de l'application (Mobile Money, virement) ; BARA'CHAP l'enregistre, puis programme
 * le réparateur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, ClockCounterClockwise, FileText } from '@phosphor-icons/react'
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
import { ErreurApi, messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import { LogoOperateur } from '@/composants/Operateurs'
import { FeuilleCodeSecret } from '@/composants/PaveCodeSecret'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, ListeCarte, Rubrique } from '@/composants/ui/carte'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

const ISSUES: Readonly<Partial<Record<DevisClient['statut'], string>>> = {
  accepte: 'Accepté',
  refuse: 'Refusé',
  expire: 'Expiré sans réponse',
  annule: 'Annulé',
  retire: 'Retiré par BARA’CHAP pour être corrigé',
}

const CODES_PAVE: ReadonlySet<string> = new Set(['code_secret_invalide', 'code_secret_bloque', 'code_secret_requis'])

/** L'erreur à afficher sur le pavé (code faux, bloqué), ou rien si elle est d'une autre nature. */
function erreurDuCode(erreur: unknown): ErreurApi | null {
  return erreur instanceof ErreurApi && CODES_PAVE.has(erreur.code) ? erreur : null
}

function DevisAExaminer({ demandeId, devis }: { demandeId: string; devis: DevisClient }) {
  const clientRequetes = useQueryClient()
  const [etape, setEtape] = useState<'choix' | 'accord' | 'refus'>('choix')
  const [motif, setMotif] = useState('')
  const relire = () => clientRequetes.invalidateQueries({ queryKey: [...CLE_DEMANDES] })
  const { data: moi } = useQuery(requeteMoi)
  const [pave, setPave] = useState(false)
  const accord = useMutation({
    mutationFn: (code?: string) => accepterDevis(demandeId, devis.id, code),
    onSuccess: () => {
      setPave(false)
      return relire()
    },
    onError: (erreur) => {
      // Le compte a un code secret que l'écran ignorait encore : on le demande.
      if (erreur instanceof ErreurApi && erreur.code === 'code_secret_requis') setPave(true)
    },
  })
  const erreurCode = erreurDuCode(accord.error)
  const confirmer = () => (moi?.a_code_secret ? setPave(true) : accord.mutate(undefined))
  const refus = useMutation({ mutationFn: () => refuserDevis(demandeId, devis.id, motif.trim()), onSuccess: relire })
  const complement = devis.type === 'complementaire'

  return (
    <Carte className="space-y-5 ring-1 ring-foreground/15">
      <div className="flex items-start gap-3.5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
          <FileText className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1 pt-0.5">
          <h3 className="text-lg font-semibold tracking-tight">
            {complement ? 'Travail en plus à accepter' : 'Votre devis'}
          </h3>
          {devis.objet && <p className="whitespace-pre-wrap text-sm">{devis.objet}</p>}
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 rounded-2xl bg-encre p-4 text-white">
          <dt className="text-sm text-white/70">Prix{complement ? ' du travail en plus' : ''}</dt>
          <dd className="text-3xl font-extrabold tracking-tight tabular-nums">{formaterFcfa(devis.prix_client)}</dd>
        </div>
        {devis.acompte > 0 && (
          <div className="space-y-1 rounded-2xl bg-muted/70 p-4">
            <dt className="text-sm text-muted-foreground">Acompte à verser à l’accord</dt>
            <dd className="text-2xl font-extrabold tracking-tight tabular-nums">{formaterFcfa(devis.acompte)}</dd>
          </div>
        )}
      </dl>
      <p className="text-sm text-muted-foreground">
        {devis.mention}. Valable jusqu’au {formaterDateHeure(devis.expire_le)}.
      </p>

      {etape === 'choix' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Bouton taille="grande" className="sm:flex-1" onClick={() => setEtape('accord')}>
            Accepter le devis
          </Bouton>
          <Bouton taille="grande" variante="contour" className="sm:flex-1" onClick={() => setEtape('refus')}>
            Refuser
          </Bouton>
        </div>
      )}

      {etape === 'accord' && (
        <div className="space-y-3 rounded-xl bg-muted p-4">
          <p className="text-sm leading-relaxed">
            Vous acceptez ce devis de <strong>{formaterFcfa(devis.prix_client)}</strong>
            {devis.acompte > 0 && (
              <>
                {' '}
                et vous vous engagez à verser un acompte de <strong>{formaterFcfa(devis.acompte)}</strong>
              </>
            )}
            .
          </p>
          {accord.isError && !erreurCode && <Alerte>{messageErreur(accord.error)}</Alerte>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Bouton onClick={confirmer} disabled={accord.isPending}>
              {accord.isPending ? 'Envoi…' : 'Je confirme'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')} disabled={accord.isPending}>
              Retour
            </Bouton>
          </div>
          <FeuilleCodeSecret
            ouvert={pave}
            onFermer={() => {
              setPave(false)
              accord.reset()
            }}
            titre="Code secret"
            sousTitre={<>Pour accepter le devis de {formaterFcfa(devis.prix_client)}</>}
            onValider={(code) => accord.mutateAsync(code)}
            erreur={erreurCode?.message}
            bloque={erreurCode?.code === 'code_secret_bloque'}
            chargement={accord.isPending}
          />
        </div>
      )}

      {etape === 'refus' && (
        <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
          <ZoneTexte
            libelle="Pourquoi ? (facultatif)"
            aide="Trop cher, délai, autre solution trouvée… Cela nous aide à vous proposer mieux."
            rows={2}
            maxLength={500}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
          {refus.isError && <Alerte>{messageErreur(refus.error)}</Alerte>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Bouton variante="danger" onClick={() => refus.mutate()} disabled={refus.isPending}>
              {refus.isPending ? 'Envoi…' : 'Refuser le devis'}
            </Bouton>
            <Bouton variante="discret" onClick={() => setEtape('choix')} disabled={refus.isPending}>
              Retour
            </Bouton>
          </div>
        </div>
      )}
    </Carte>
  )
}

function AcompteAttendu({ devis, verse }: { devis: DevisClient; verse: number }) {
  const reste = Math.max(0, devis.acompte - verse)
  return (
    <Carte className="flex items-start gap-3.5">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-succes">
        <CheckCircle className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 space-y-1.5 pt-0.5">
        <p className="font-bold">Devis accepté{devis.repondu_le && ` le ${formaterDateHeure(devis.repondu_le)}`}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Prochaine étape : verser l’acompte de <strong>{formaterFcfa(reste)}</strong>
          {verse > 0 && ` (déjà reçu : ${formaterFcfa(verse)})`}. BARA’CHAP vous contacte pour le paiement par Mobile
          Money ou virement, puis programme le réparateur dès réception.
        </p>
      </div>
    </Carte>
  )
}

function Paiements({ paiements }: { paiements: PaiementClient[] }) {
  return (
    <ListeCarte>
      {paiements.map((p) => (
        <li key={p.id} className="flex items-center gap-3.5 p-4 sm:p-5">
          <LogoOperateur moyen={p.moyen} />
          <span className="min-w-0 flex-1 text-sm font-semibold">
            {OBJETS_PAIEMENT[p.objet]} · {MOYENS_PAIEMENT[p.moyen]}
            <span className="block text-xs font-normal text-muted-foreground">
              {formaterDateHeure(p.cree_le)} · réf. {p.reference_externe}
            </span>
          </span>
          <strong className="shrink-0 text-sm font-semibold tabular-nums">{formaterFcfa(p.montant)}</strong>
        </li>
      ))}
    </ListeCarte>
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
    <Rubrique titre="Devis et paiements">
      {enAttente.map((d) => (
        <DevisAExaminer key={d.id} demandeId={demandeId} devis={d} />
      ))}
      {accordInitial && statut === 'DEVIS_ENVOYE' && (
        <AcompteAttendu devis={accordInitial} verse={sommeVersee(paiements)} />
      )}
      {anciens.length > 0 && (
        <ListeCarte>
          {anciens.map((d) => (
            <li key={d.id} className="flex items-start gap-3.5 p-4 text-sm text-muted-foreground sm:p-5">
              <ClockCounterClockwise className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                {d.type === 'complementaire' ? 'Travail en plus' : 'Devis'} de {formaterFcfa(d.prix_client)} du{' '}
                {formaterDateHeure(d.cree_le)} · {ISSUES[d.statut] ?? d.statut}
              </span>
            </li>
          ))}
        </ListeCarte>
      )}
      {paiements.length > 0 && <Paiements paiements={paiements} />}
    </Rubrique>
  )
}
