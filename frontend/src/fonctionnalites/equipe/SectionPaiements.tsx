/**
 * L'argent du client sur ce dossier : acompte attendu, versements reçus, saisie d'un versement.
 *
 * Le client paie hors de l'application (Mobile Money, espèces, virement). L'administrateur
 * saisit ici ce qui est arrivé, avec la référence de la transaction : la même référence
 * saisie deux fois n'ajoute rien. Une erreur de saisie s'annule avec un motif, sans effacer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

type Moyen = Schema<'Moyen'>
const MONTANT_MAX = 100_000_000

function lireMontant(saisie: string, minimum: number): number | undefined {
  const nombre = Number(saisie.replace(/\s/g, ''))
  return saisie.trim() !== '' && Number.isInteger(nombre) && nombre >= minimum && nombre <= MONTANT_MAX
    ? nombre
    : undefined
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
    <div className="space-y-3 rounded-md border border-dashed p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Champ
          libelle={`Montant reçu (${OBJETS_PAIEMENT[objet].toLowerCase()}, F CFA)`}
          inputMode="numeric"
          value={montant}
          onChange={(e) => setMontant(e.target.value)}
          erreur={montant && valeurMontant === undefined ? 'Un montant entier en F CFA' : undefined}
        />
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="moyen-paiement">
            Moyen
          </label>
          <select
            id="moyen-paiement"
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
            value={moyen}
            onChange={(e) => setMoyen(e.target.value as Moyen)}
          >
            {Object.entries(MOYENS_PAIEMENT).map(([valeur, texte]) => (
              <option key={valeur} value={valeur}>
                {texte}
              </option>
            ))}
          </select>
        </div>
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
      <div className="flex flex-wrap gap-2">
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
    </div>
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
    <li className="space-y-2 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className={cn(annule && 'text-muted-foreground line-through')}>
          {OBJETS_PAIEMENT[paiement.objet]} · {MOYENS_PAIEMENT[paiement.moyen]} · réf. {paiement.reference_externe}
          <span className="block text-xs text-muted-foreground no-underline">
            {formaterDateHeure(paiement.cree_le)}
            {paiement.frais > 0 && ` · frais ${formaterFcfa(paiement.frais)}`}
          </span>
        </span>
        <strong className={cn('tabular-nums', annule && 'text-muted-foreground line-through')}>
          {paiement.sens === 'sortant' ? '−' : ''}
          {formaterFcfa(paiement.montant)}
        </strong>
      </div>
      {annule && <p className="text-xs text-muted-foreground">Saisie annulée : {paiement.annulation_motif}</p>}
      {admin && !annule && !ouvert && (
        <Bouton taille="petite" variante="discret" onClick={() => setOuvert(true)}>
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

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Paiements du client</h2>
      {accord && (
        <div
          className={cn(
            'rounded-lg border bg-background p-4 text-sm',
            resteAcompte > 0 ? 'border-amber-300' : 'border-emerald-300',
          )}
        >
          <p>
            Acompte demandé : <strong>{formaterFcfa(accord.acompte)}</strong> · reçu :{' '}
            <strong>{formaterFcfa(Math.min(verse, accord.acompte))}</strong>
          </p>
          <p className={resteAcompte > 0 ? 'text-amber-800' : 'text-emerald-700'}>
            {resteAcompte > 0
              ? `Reste ${formaterFcfa(resteAcompte)} à encaisser avant d’affecter un réparateur.`
              : 'Acompte encaissé.'}
          </p>
        </div>
      )}

      {paiements.length > 0 && (
        <ul className="divide-y rounded-lg border bg-background">
          {paiements.map((p) => (
            <LignePaiement key={p.id} demandeId={demandeId} paiement={p} admin={admin} />
          ))}
        </ul>
      )}

      {admin &&
        (saisie ? (
          <SaisieVersement
            demandeId={demandeId}
            objet={objet}
            suggestion={resteAcompte}
            surFin={() => setSaisie(false)}
          />
        ) : (
          <Bouton variante={resteAcompte > 0 ? 'principal' : 'contour'} onClick={() => setSaisie(true)}>
            Enregistrer un versement du client
          </Bouton>
        ))}
      {!admin && resteAcompte > 0 && (
        <p className="text-sm text-muted-foreground">Seul un administrateur enregistre les paiements reçus.</p>
      )}
    </section>
  )
}
