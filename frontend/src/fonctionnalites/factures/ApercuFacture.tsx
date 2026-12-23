/**
 * La facture, telle qu'on la lit à l'écran et qu'on l'imprime en A4 (« Télécharger en PDF ») :
 * logo, numéro, statut, dates, client, lignes, total en F CFA, ce qui reste à payer, mentions.
 *
 * `ImpressionFacture` en rend une copie dans un portail sous <body> : la feuille de style
 * d'impression (`impression.css`) n'imprime qu'elle, sans la coque de l'application.
 */
import { createPortal } from 'react-dom'

import { type Facture, STATUTS_FACTURE } from '@/api/factures'
import { MOYENS_PAIEMENT } from '@/api/paiements'
import { LogoComplet } from '@/composants/Logo'
import { LogoOperateur } from '@/composants/Operateurs'
import { Pastille } from '@/composants/ui/pastille'
import { Montant } from '@/fonctionnalites/finances/elements'
import { cn } from '@/lib/utils'

import { formaterDateLongue } from './facture'
import './impression.css'

const MOYENS_AFFICHES = ['wave', 'orange_money', 'mtn_money', 'moov_money'] as const

function Info({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold tracking-wider text-[#8a8580] uppercase">{libelle}</dt>
      <dd className="mt-0.5 text-sm font-semibold">{valeur}</dd>
    </div>
  )
}

/** Le tampon « Payée » : la bonne nouvelle se voit d'un coup d'œil. */
function Tampon({ date }: { date: string }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute top-28 right-6 rotate-[-12deg] rounded-xl border-[3px] border-succes/70 px-4 py-1.5 text-center text-succes/80 sm:top-24 sm:right-10"
    >
      <p className="text-xl font-extrabold tracking-[0.2em]">PAYÉE</p>
      <p className="text-[10px] font-bold tracking-wide">{formaterDateLongue(date)}</p>
    </div>
  )
}

export function ApercuFacture({ facture, className }: { facture: Facture; className?: string }) {
  const { libelle, ton } = STATUTS_FACTURE[facture.statut]
  const payee = facture.statut === 'payee'
  return (
    <article
      aria-label={`Facture ${facture.numero}`}
      className={cn(
        'facture-feuille relative mx-auto w-full max-w-[794px] overflow-hidden rounded-[22px] bg-white p-5 text-[#1f1b18] shadow-carte sm:p-10',
        className,
      )}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-marque" />
      {payee && facture.payee_le && <Tampon date={facture.payee_le} />}

      <header className="facture-bloc flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <LogoComplet className="h-16 w-auto sm:h-20" />
        <div className="text-right">
          <p className="text-[11px] font-bold tracking-[0.25em] text-primary uppercase">Facture</p>
          <p className="text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl">{facture.numero}</p>
          <Pastille ton={ton} taille="md" className="mt-1.5">
            {libelle}
          </Pastille>
        </div>
      </header>

      <dl className="facture-bloc mt-7 grid grid-cols-2 gap-4 rounded-2xl bg-[#faf7f5] p-4 sm:grid-cols-3">
        <Info libelle="Émise le" valeur={formaterDateLongue(facture.emise_le)} />
        <Info libelle={payee ? 'Échéance' : 'À payer avant le'} valeur={formaterDateLongue(facture.echeance_le)} />
        <Info libelle="Demande" valeur={facture.reference} />
      </dl>

      <div className="facture-bloc mt-6 grid gap-5 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[#8a8580] uppercase">De</p>
          <p className="mt-1 font-bold">BARA’CHAP</p>
          <p className="text-sm text-[#6b6560]">Réparation et services · Côte d’Ivoire</p>
        </div>
        <div className="sm:text-right">
          <p className="text-[11px] font-semibold tracking-wider text-[#8a8580] uppercase">Facturé à</p>
          <p className="mt-1 font-bold">{facture.client_nom}</p>
          {facture.client_adresse && <p className="text-sm text-[#6b6560]">{facture.client_adresse}</p>}
          {facture.client_contact && <p className="text-sm text-[#6b6560]">{facture.client_contact}</p>}
        </div>
      </div>

      <table className="mt-7 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-[#1f1b18] text-left text-[11px] tracking-wider uppercase">
            <th scope="col" className="w-8 py-2 pr-2 font-bold">
              N°
            </th>
            <th scope="col" className="py-2 pr-3 font-bold">
              Désignation
            </th>
            <th scope="col" className="py-2 text-right font-bold">
              Montant
            </th>
          </tr>
        </thead>
        <tbody>
          {facture.lignes.map((ligne, i) => (
            <tr key={i} className="border-b border-[#ece6e1] align-top">
              <td className="py-3 pr-2 text-[#8a8580] tabular-nums">{i + 1}</td>
              <td className="py-3 pr-3 font-medium">{ligne.libelle}</td>
              <td className="py-3 text-right">
                <Montant valeur={ligne.montant} className="font-semibold" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="facture-bloc mt-5 flex justify-end">
        <dl className="w-full space-y-2 text-sm sm:w-80">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6b6560]">Total</dt>
            <dd>
              <Montant valeur={facture.montant} className="text-base" />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#6b6560]">Déjà payé</dt>
            <dd>
              <Montant valeur={facture.deja_paye} signe={facture.deja_paye > 0 ? '−' : undefined} />
            </dd>
          </div>
          <div
            className={cn(
              'mt-3 flex items-center justify-between gap-4 rounded-2xl px-4 py-3.5',
              payee ? 'bg-succes/12 text-succes-fonce' : 'bg-encre text-white',
            )}
          >
            <dt className="font-semibold">{payee ? 'Réglée' : 'Reste à payer'}</dt>
            <dd>
              <Montant valeur={payee ? facture.montant : facture.reste_a_payer} className="text-2xl" />
            </dd>
          </div>
        </dl>
      </div>

      <footer className="facture-bloc mt-8 space-y-3 border-t border-[#ece6e1] pt-5 text-xs leading-relaxed text-[#6b6560]">
        {!payee && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="font-semibold text-[#1f1b18]">Payer par</span>
            <ul className="flex items-center gap-1.5" aria-label="Moyens de paiement">
              {MOYENS_AFFICHES.map((m) => (
                <li key={m} title={MOYENS_PAIEMENT[m]}>
                  <LogoOperateur moyen={m} className="size-7" />
                </li>
              ))}
            </ul>
            <span>ou virement, avec la référence {facture.numero}.</span>
          </div>
        )}
        <p>Montants en francs CFA (XOF). Document émis par BARA’CHAP, non modifiable.</p>
      </footer>
    </article>
  )
}

/** La copie imprimable, hors de la coque (voir `impression.css`). */
export function ImpressionFacture({ facture }: { facture: Facture }) {
  return createPortal(
    <div className="zone-impression">
      <ApercuFacture facture={facture} />
    </div>,
    document.body,
  )
}
