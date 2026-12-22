/**
 * Les devis d'une demande, côté client : accepter ou refuser, puis l'acompte à verser.
 *
 * Accepter engage l'entreprise : on fait confirmer le montant avant d'envoyer, puis, si le
 * compte a un code secret, on le demande sur le pavé à 4 chiffres. L'acompte se
 * paie hors de l'application (Mobile Money, virement) ; BARA'CHAP l'enregistre, puis programme
 * le réparateur.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, HourglassMedium } from '@phosphor-icons/react'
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
import { LogoOperateur, PileOperateurs } from '@/composants/Operateurs'
import { TuileIcone } from '@/composants/TuileIcone'
import { FeuilleCodeSecret } from '@/composants/PaveCodeSecret'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, ListeCarte, Rubrique } from '@/composants/ui/carte'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { BlocFacture } from '@/fonctionnalites/factures/BlocFacture'
import { BarreReglement, GroupeMois, LigneArgent, Montant } from '@/fonctionnalites/finances/elements'
import { formaterJourCourt, grouperParMois } from '@/fonctionnalites/finances/periodes'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'

const ISSUES: Readonly<Partial<Record<DevisClient['statut'], { libelle: string; ton: TonPastille }>>> = {
  accepte: { libelle: 'Accepté', ton: 'succes' },
  refuse: { libelle: 'Refusé', ton: 'erreur' },
  expire: { libelle: 'Expiré', ton: 'neutre' },
  annule: { libelle: 'Annulé', ton: 'neutre' },
  retire: { libelle: 'Retiré pour correction', ton: 'info' },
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
    <Carte className="space-y-5 ring-2 ring-primary/25">
      <div className="flex items-start gap-3.5">
        <TuileIcone icone={FileText} teinte="indigo" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold tracking-tight">
              {complement ? 'Travail en plus à accepter' : 'Votre devis'}
            </h3>
            <Pastille ton="attention">À répondre</Pastille>
          </div>
          {devis.objet && <p className="text-sm whitespace-pre-wrap">{devis.objet}</p>}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl bg-encre p-5 text-white">
        <p className="text-sm text-white/70">Prix{complement ? ' du travail en plus' : ''}</p>
        <Montant valeur={devis.prix_client} className="block text-[40px] leading-none" />
        {devis.acompte > 0 && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-sm">
            <span className="text-white/75">Acompte à l’accord</span>
            <Montant valeur={devis.acompte} />
          </p>
        )}
      </div>
      <p className="text-[13px] text-muted-foreground">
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
    <Carte className="space-y-4">
      <div className="flex items-start gap-3.5">
        <TuileIcone icone={HourglassMedium} teinte="orange" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Devis accepté{devis.repondu_le && ` le ${formaterDateHeure(devis.repondu_le)}`}</p>
          <p className="text-sm text-muted-foreground">
            Prochaine étape : verser l’acompte de <strong className="text-foreground">{formaterFcfa(reste)}</strong>
            {verse > 0 && ` (déjà reçu : ${formaterFcfa(verse)})`}.
          </p>
        </div>
      </div>
      <BarreReglement paye={Math.min(verse, devis.acompte)} du={devis.acompte} />
      <div className="flex items-center gap-3 rounded-2xl bg-muted/60 px-3.5 py-3">
        <PileOperateurs />
        <p className="min-w-0 text-[13px] leading-snug text-muted-foreground">
          BARA’CHAP vous contacte pour le paiement, puis programme le réparateur.
        </p>
      </div>
    </Carte>
  )
}

function Paiements({ paiements }: { paiements: PaiementClient[] }) {
  const groupes = grouperParMois(
    [...paiements].sort((a, b) => b.cree_le.localeCompare(a.cree_le)),
    (p) => p.cree_le,
    (p) => p.montant,
  )
  return (
    <div className="space-y-4">
      {groupes.map((groupe) => (
        <GroupeMois key={groupe.cle} titre={groupe.titre} total={groupe.total}>
          {groupe.elements.map((p) => (
            <LigneArgent
              key={p.id}
              visuel={<LogoOperateur moyen={p.moyen} />}
              titre={OBJETS_PAIEMENT[p.objet]}
              detail={`${MOYENS_PAIEMENT[p.moyen]} · réf. ${p.reference_externe}`}
              montant={p.montant}
              ton="entrant"
              date={p.cree_le}
            />
          ))}
        </GroupeMois>
      ))}
    </div>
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
      <BlocFacture demandeId={demandeId} statut={statut} espace="client" />
      {enAttente.map((d) => (
        <DevisAExaminer key={d.id} demandeId={demandeId} devis={d} />
      ))}
      {accordInitial && statut === 'DEVIS_ENVOYE' && (
        <AcompteAttendu devis={accordInitial} verse={sommeVersee(paiements)} />
      )}
      {anciens.length > 0 && (
        <ListeCarte>
          {anciens.map((d) => {
            const issue = ISSUES[d.statut]
            return (
              <li key={d.id} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                    {d.type === 'complementaire' ? 'Travail en plus' : 'Devis'}
                  </span>
                  <span className="block text-xs text-muted-foreground">{formaterJourCourt(d.cree_le)}</span>
                </span>
                <Montant
                  valeur={d.prix_client}
                  ton={d.statut === 'accepte' ? 'normal' : 'barre'}
                  className="text-[15px]"
                />
                <Pastille ton={issue?.ton ?? 'neutre'} className="w-28 justify-center">
                  {issue?.libelle ?? d.statut}
                </Pastille>
              </li>
            )
          })}
        </ListeCarte>
      )}
      {paiements.length > 0 && <Paiements paiements={paiements} />}
    </Rubrique>
  )
}
