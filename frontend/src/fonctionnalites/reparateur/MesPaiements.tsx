/** Les paiements du prestataire : reste à recevoir en grand, puis l'historique filtrable. */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDownLeft, CaretRight, type Icon, MinusCircle, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import { requetePaiements } from '@/api/reparateur'
import type { Schema } from '@/api/types'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { CarteHero } from '@/composants/CarteHero'
import { LogoOperateur, PileOperateurs } from '@/composants/Operateurs'
import type { Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ListeCarte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { normaliser } from './filtres-opportunites'
import { PleineLargeur } from './PleineLargeur'

type Onglet = 'tout' | 'a_recevoir' | 'recus' | 'retenues'

const ONGLETS: Readonly<Record<Onglet, string>> = {
  tout: 'Tout',
  a_recevoir: 'À recevoir',
  recus: 'Reçus',
  retenues: 'Retenues',
}

type Ligne = {
  cle: string
  genre: Exclude<Onglet, 'tout'>
  titre: string
  detail: string
  montant: number
  moyen?: Schema<'Moyen'>
  date?: string
}

const STYLES = {
  a_recevoir: { Icone: Receipt, teinte: 'orange', texte: 'text-foreground', signe: '' },
  recus: { Icone: ArrowDownLeft, teinte: 'vert', texte: 'text-succes-fonce', signe: '+' },
  retenues: { Icone: MinusCircle, teinte: 'rouge', texte: 'text-destructive', signe: '−' },
} as const satisfies Record<string, { Icone: Icon; teinte: Teinte; texte: string; signe: string }>

export function MesPaiements() {
  const { data, isPending, error } = useQuery(requetePaiements)
  const [onglet, setOnglet] = useState<Onglet>('tout')
  const [texte, setTexte] = useState('')
  const reste = data?.a_recevoir.reduce((somme, ligne) => somme + ligne.reste, 0) ?? 0
  const recu = data?.paiements.reduce((somme, paiement) => somme + paiement.montant, 0) ?? 0

  const lignes: Ligne[] = data
    ? [
        ...data.a_recevoir.map((l) => ({
          cle: `a-${l.demande_id}`,
          genre: 'a_recevoir' as const,
          titre: `Mission ${l.reference}`,
          detail: `dû ${formaterFcfa(l.du)} · payé ${formaterFcfa(l.paye)}${l.retenu > 0 ? ` · retenu ${formaterFcfa(l.retenu)}` : ''}`,
          montant: l.reste,
        })),
        ...data.paiements.map((p) => ({
          cle: `p-${p.id}`,
          genre: 'recus' as const,
          titre: `${OBJETS_PAIEMENT[p.objet]} · ${p.reference}`,
          detail: `${MOYENS_PAIEMENT[p.moyen]} · réf. ${p.reference_externe}`,
          montant: p.montant,
          moyen: p.moyen,
          date: p.cree_le,
        })),
        ...data.retenues.map((r, i) => ({
          cle: `r-${r.reference}-${i}`,
          genre: 'retenues' as const,
          titre: `${r.reference} · ${r.motif}`,
          detail: 'Retenue',
          montant: r.montant,
          date: r.cree_le,
        })),
      ]
    : []
  const mots = normaliser(texte).split(/\s+/).filter(Boolean)
  const visibles = lignes.filter(
    (l) =>
      (onglet === 'tout' || l.genre === onglet) &&
      mots.every((mot) => normaliser(`${l.titre} ${l.detail}`).includes(mot)),
  )
  const effacer = () => {
    setTexte('')
    setOnglet('tout')
  }

  return (
    <PleineLargeur className="@container space-y-6">
      <EnTetePage titre="Mes paiements" retour={{ to: '/reparateur', libelle: 'Accueil' }} />
      {isPending && <Chargement lignes={3} />}
      {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-12">
            <CarteHero
              className="@4xl:col-span-8"
              titre="Reste à recevoir"
              valeur={formaterFcfa(reste)}
              sousTitre={
                <>
                  Déjà reçu : <strong className="text-white tabular-nums">{formaterFcfa(recu)}</strong>
                  {data.solde_retenues > 0 && ` · retenues en cours : ${formaterFcfa(data.solde_retenues)}`}
                </>
              }
            />

            <Link
              to="/reparateur/numero-paiement"
              className="flex items-center gap-3.5 rounded-2xl bg-card px-4 py-3.5 shadow-carte transition-colors hover:bg-muted/40 sm:px-5 @4xl:col-span-4 @4xl:flex-col @4xl:items-start @4xl:justify-between @4xl:p-6"
            >
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-bold">Où arrivent mes gains</span>
                <span className="block text-muted-foreground">Changer de numéro</span>
              </span>
              <PileOperateurs />
              <CaretRight className="size-4 shrink-0 text-muted-foreground/60 @4xl:hidden" aria-hidden />
            </Link>
          </div>

          {lignes.length === 0 ? (
            <EtatVide illustration="money-bag" titre="Aucun paiement pour l’instant." />
          ) : (
            <>
              <div className="space-y-3">
                <BarreRecherche value={texte} onChange={setTexte} placeholder="Référence, motif…" />
                <div role="tablist" aria-label="Type" className="flex gap-1 rounded-full bg-muted p-1">
                  {(Object.keys(ONGLETS) as Onglet[]).map((o) => (
                    <button
                      key={o}
                      type="button"
                      role="tab"
                      aria-selected={onglet === o}
                      onClick={() => setOnglet(o)}
                      className={cn(
                        'h-10 min-w-0 flex-1 truncate rounded-full px-2 text-[13px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        onglet === o
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {ONGLETS[o]}
                    </button>
                  ))}
                </div>
              </div>
              {visibles.length === 0 ? (
                <EtatVide
                  illustration="magnifying-glass-tilted-left"
                  titre="Rien ne correspond."
                  action={
                    <Bouton variante="contour" onClick={effacer}>
                      Effacer les filtres
                    </Bouton>
                  }
                />
              ) : (
                <ListeCarte>
                  {visibles.map((ligne) => {
                    const { Icone, teinte, texte: couleur, signe } = STYLES[ligne.genre]
                    return (
                      <li key={ligne.cle} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
                        {ligne.moyen ? (
                          <LogoOperateur moyen={ligne.moyen} />
                        ) : (
                          <TuileIcone icone={Icone} teinte={teinte} />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{ligne.titre}</p>
                          <p className="truncate text-[13px] text-muted-foreground">
                            {ligne.detail}
                            {ligne.date && ` · ${formaterDateHeure(ligne.date)}`}
                          </p>
                        </div>
                        <span className={cn('shrink-0 text-right text-sm font-bold tabular-nums', couleur)}>
                          {ligne.genre === 'a_recevoir' && (
                            <span className="block text-[11px] font-medium text-muted-foreground">reste</span>
                          )}
                          {signe}
                          {formaterFcfa(ligne.montant)}
                        </span>
                      </li>
                    )
                  })}
                </ListeCarte>
              )}
            </>
          )}
        </>
      )}
    </PleineLargeur>
  )
}
