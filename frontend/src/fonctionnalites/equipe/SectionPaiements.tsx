/**
 * L'argent du client sur ce dossier : acompte attendu, versements reçus, saisie d'un versement.
 *
 * Le client paie hors de l'application (Mobile Money, espèces, virement). L'administrateur
 * saisit ici ce qui est arrivé, avec la référence de la transaction : la même référence
 * saisie deux fois n'ajoute rien. Une erreur de saisie s'annule avec un motif, sans effacer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Receipt, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'

import { CLE_DEMANDES, type Statut } from '@/api/demandes'
import {
  annulerPaiement,
  type Devis,
  enregistrerPaiement,
  type PaiementInterne,
  requetePaiements,
  verseParLeClient,
} from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import type { Role, Schema } from '@/api/types'
import { LogoOperateur } from '@/composants/Operateurs'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { classesLibelle } from '@/composants/ui/saisie'
import { BlocFacture } from '@/fonctionnalites/factures/BlocFacture'
import { BarreReglement, GroupeMois, Montant } from '@/fonctionnalites/finances/elements'
import { formaterJourCourt, grouperParMois } from '@/fonctionnalites/finances/periodes'
import { formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

type Moyen = Schema<'Moyen'>
const MONTANT_MAX = 100_000_000

function lireMontant(saisie: string, minimum: number): number | undefined {
  const nombre = Number(saisie.replace(/\s/g, ''))
  return saisie.trim() !== '' && Number.isInteger(nombre) && nombre >= minimum && nombre <= MONTANT_MAX
    ? nombre
    : undefined
}

/** Le moyen de paiement, en tuiles à logo (les vrais logos des opérateurs). */
function ChoixMoyen({ valeur, surChoix }: { valeur: Moyen; surChoix: (moyen: Moyen) => void }) {
  return (
    <fieldset className="space-y-2 sm:col-span-2">
      <legend className={classesLibelle}>Moyen</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {(Object.keys(MOYENS_PAIEMENT) as Moyen[]).map((m) => (
          <label
            key={m}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-2 text-center text-[11px] leading-tight font-semibold ring-1 transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              valeur === m ? 'bg-primary-doux text-primary-fonce ring-primary/50' : 'ring-border hover:bg-muted/60',
            )}
          >
            <input
              type="radio"
              name="moyen-paiement"
              value={m}
              checked={valeur === m}
              onChange={() => surChoix(m)}
              className="sr-only"
            />
            <LogoOperateur moyen={m} />
            {MOYENS_PAIEMENT[m]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function SaisieVersement({
  demandeId,
  objet,
  suggestion,
  surFin,
}: {
  demandeId: string
  objet: 'acompte' | 'solde'
  suggestion: number
  surFin: () => void
}) {
  const clientRequetes = useQueryClient()
  const [montant, setMontant] = useState(suggestion > 0 ? String(suggestion) : '')
  const [moyen, setMoyen] = useState<Moyen>('wave')
  const [reference, setReference] = useState('')
  const [frais, setFrais] = useState('0')
  const valeurMontant = lireMontant(montant, 1)
  const valeurFrais = lireMontant(frais, 0)
  const saisie = useMutation({
    mutationFn: () =>
      enregistrerPaiement(demandeId, {
        objet,
        montant: valeurMontant!,
        moyen,
        reference_externe: reference.trim(),
        frais: valeurFrais!,
      }),
    onSuccess: async () => {
      // Un acompte complet fait passer la demande à « acceptée » : tout le dossier est relu.
      await clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES })
      surFin()
    },
  })

  return (
    <Carte className="space-y-5 ring-2 ring-primary/30">
      <h3 className="text-[17px] font-bold">Nouveau versement</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Champ
          libelle={`Montant reçu (${OBJETS_PAIEMENT[objet].toLowerCase()}, F CFA)`}
          inputMode="numeric"
          value={montant}
          onChange={(e) => setMontant(e.target.value)}
          erreur={montant && valeurMontant === undefined ? 'Un montant entier en F CFA' : undefined}
        />
        <ChoixMoyen valeur={moyen} surChoix={setMoyen} />
        <Champ
          libelle="Référence de la transaction"
          aide="Numéro donné par Wave, Orange Money…, ou numéro du reçu."
          value={reference}
          maxLength={100}
          onChange={(e) => setReference(e.target.value)}
        />
        <Champ
          libelle="Frais de l’opérateur (F CFA)"
          inputMode="numeric"
          value={frais}
          onChange={(e) => setFrais(e.target.value)}
          erreur={valeurFrais === undefined ? 'Un montant entier, 0 si aucun' : undefined}
        />
      </div>
      {saisie.isError && <Alerte>{messageErreur(saisie.error)}</Alerte>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton
          onClick={() => saisie.mutate()}
          disabled={valeurMontant === undefined || valeurFrais === undefined || !reference.trim() || saisie.isPending}
        >
          {saisie.isPending ? 'Enregistrement…' : 'Enregistrer le versement'}
        </Bouton>
        <Bouton variante="discret" onClick={surFin}>
          Annuler
        </Bouton>
      </div>
    </Carte>
  )
}

function LignePaiement({
  demandeId,
  paiement,
  admin,
}: {
  demandeId: string
  paiement: PaiementInterne
  admin: boolean
}) {
  const clientRequetes = useQueryClient()
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  const annulation = useMutation({
    mutationFn: () => annulerPaiement(demandeId, paiement.id, motif.trim()),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES }),
  })
  const annule = paiement.statut === 'annule'

  return (
    <li className="space-y-2 px-4 py-3.5 sm:px-5">
      <div className="flex items-center gap-3.5">
        <LogoOperateur moyen={paiement.moyen} className={cn(annule && 'opacity-40 grayscale')} />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[15px] font-semibold', annule && 'text-muted-foreground')}>
            {OBJETS_PAIEMENT[paiement.objet]} · {MOYENS_PAIEMENT[paiement.moyen]}
          </span>
          <span className="block truncate text-[13px] text-muted-foreground">
            réf. {paiement.reference_externe}
            {paiement.frais > 0 && ` · frais ${formaterFcfa(paiement.frais)}`}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <Montant
            valeur={paiement.montant}
            {...(paiement.sens === 'sortant' ? { signe: '−' as const } : { signe: '+' as const })}
            ton={annule ? 'barre' : paiement.sens === 'sortant' ? 'sortant' : 'entrant'}
            className="block text-[15px]"
          />
          <time dateTime={paiement.cree_le} className="block text-xs text-muted-foreground">
            {formaterJourCourt(paiement.cree_le)}
          </time>
        </span>
      </div>
      {annule && (
        <p className="pl-[54px] text-xs text-muted-foreground">Saisie annulée : {paiement.annulation_motif}</p>
      )}
      {admin && !annule && !ouvert && (
        <Bouton taille="petite" variante="discret" className="ml-[42px]" onClick={() => setOuvert(true)}>
          Annuler cette saisie
        </Bouton>
      )}
      {ouvert && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <Champ libelle="Motif" value={motif} maxLength={500} onChange={(e) => setMotif(e.target.value)} />
          </div>
          <Bouton
            taille="petite"
            variante="danger"
            onClick={() => annulation.mutate()}
            disabled={!motif.trim() || annulation.isPending}
          >
            Annuler la saisie
          </Bouton>
          <Bouton taille="petite" variante="discret" onClick={() => setOuvert(false)}>
            Garder
          </Bouton>
        </div>
      )}
      {annulation.isError && <Alerte>{messageErreur(annulation.error)}</Alerte>}
    </li>
  )
}

export function SectionPaiements({
  demandeId,
  statut,
  devis,
  role,
}: {
  demandeId: string
  statut: Statut
  devis: Devis[]
  role: Role
}) {
  const { data: paiements = [] } = useQuery(requetePaiements(demandeId))
  const [saisie, setSaisie] = useState(false)
  const accord = devis.find((d) => d.type === 'initial' && d.statut === 'accepte')
  const admin = role === 'admin'
  if (!accord && paiements.length === 0) return null

  const verse = verseParLeClient(paiements)
  const resteAcompte = accord ? Math.max(0, accord.acompte - verse) : 0
  const objet = statut === 'FACTUREE' ? 'solde' : 'acompte'
  const aFacturer = devis.filter((d) => d.statut === 'accepte').reduce((somme, d) => somme + d.prix_client, 0)
  const groupes = grouperParMois(
    [...paiements].sort((a, b) => b.cree_le.localeCompare(a.cree_le)),
    (p) => p.cree_le,
    (p) => (p.statut === 'annule' ? 0 : p.sens === 'sortant' ? -p.montant : p.montant),
  )

  return (
    <Rubrique titre="Paiements du client">
      <BlocFacture demandeId={demandeId} statut={statut} espace="equipe" admin={admin} total={aFacturer} />
      {accord && (
        <Carte className="space-y-4">
          <dl className="grid grid-cols-2 gap-3">
            <div className="flex items-start gap-3">
              <TuileIcone icone={Receipt} teinte="indigo" />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Acompte demandé</dt>
                <dd>
                  <Montant valeur={accord.acompte} className="text-2xl" />
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <TuileIcone icone={Wallet} teinte="vert" />
              <div className="min-w-0">
                <dt className="text-xs text-muted-foreground">Déjà reçu</dt>
                <dd>
                  <Montant valeur={Math.min(verse, accord.acompte)} className="text-2xl" />
                </dd>
              </div>
            </div>
          </dl>
          <BarreReglement paye={Math.min(verse, accord.acompte)} du={accord.acompte} />
          <p
            className={cn(
              'rounded-2xl px-3.5 py-2.5 text-sm font-medium',
              resteAcompte > 0 ? 'bg-attention/18 text-attention-fonce' : 'bg-succes/12 text-succes-fonce',
            )}
          >
            {resteAcompte > 0
              ? `Reste ${formaterFcfa(resteAcompte)} à encaisser avant d’affecter un réparateur.`
              : 'Acompte encaissé.'}
          </p>
        </Carte>
      )}

      {groupes.map((groupe) => (
        <GroupeMois key={groupe.cle} titre={groupe.titre} total={groupe.total}>
          {groupe.elements.map((p) => (
            <LignePaiement key={p.id} demandeId={demandeId} paiement={p} admin={admin} />
          ))}
        </GroupeMois>
      ))}

      {admin &&
        (saisie ? (
          <SaisieVersement
            demandeId={demandeId}
            objet={objet}
            suggestion={resteAcompte}
            surFin={() => setSaisie(false)}
          />
        ) : (
          <Bouton
            variante={resteAcompte > 0 ? 'principal' : 'contour'}
            className="w-full sm:w-auto"
            onClick={() => setSaisie(true)}
          >
            Enregistrer un versement du client
          </Bouton>
        ))}
      {!admin && resteAcompte > 0 && (
        <p className="px-1 text-sm text-muted-foreground">Seul un administrateur enregistre les paiements reçus.</p>
      )}
    </Rubrique>
  )
}
