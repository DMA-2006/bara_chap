/**
 * L'argent qui circule : trois chiffres, les semaines en bougies (lisibles d'une phrase), les
 * jours en courbes, puis chaque mouvement avec qui l'a saisi ou annulé.
 */
import { ArrowDownLeft, ArrowUpRight, Receipt } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { formaterF, formaterFCompact } from '@/api/activite-equipe'
import { messageErreur } from '@/api/erreurs'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import {
  requeteResumeArgent,
  requeteTransactions,
  type FiltresTransactions,
  type ResumeArgent,
  type Transaction,
} from '@/api/tracabilite'
import { LogoOperateur } from '@/composants/Operateurs'
import { GraphiqueBougies } from '@/composants/graphiques/GraphiqueBougies'
import { GraphiqueCourbes } from '@/composants/graphiques/GraphiqueCourbes'
import { TEINTES } from '@/composants/teintes'
import { Alerte } from '@/composants/ui/alerte'
import { Carte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { Pastille } from '@/composants/ui/pastille'
import { PagesServeur } from '@/fonctionnalites/equipe/administration/PagesServeur'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { libelleJour, moyenneDuJour, phraseBougie, phraseJour } from './phrases'
import { PucesFiltre } from './PucesFiltre'

const RETOUR = { to: '/equipe/administration', libelle: 'Administration' } as const

const PERIODES = [
  { valeur: '30', libelle: '30 jours' },
  { valeur: '90', libelle: '3 mois' },
  { valeur: '180', libelle: '6 mois' },
  { valeur: '365', libelle: '1 an' },
] as const

const MOYENS = [undefined, ...(Object.keys(MOYENS_PAIEMENT) as (keyof typeof MOYENS_PAIEMENT)[])] as const

const SENS = [
  { valeur: undefined, libelle: 'Tout' },
  { valeur: 'entrant', libelle: 'Reçus' },
  { valeur: 'sortant', libelle: 'Versés' },
] as const

export function Transactions() {
  const [periode, setPeriode] = useState<(typeof PERIODES)[number]['valeur']>('90')
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <EnTetePage
        titre="Transactions"
        sousTitre="Tout l’argent reçu des clients et versé aux réparateurs."
        retour={RETOUR}
      />
      <PucesFiltre libelle="Période" options={PERIODES} valeur={periode} surChoix={setPeriode} />
      <Resume jours={Number(periode)} />
      <ListeTransactions />
    </div>
  )
}

function Resume({ jours }: { jours: number }) {
  const { data, isPending, isError, error } = useQuery(requeteResumeArgent(jours))
  if (isPending) return <Chargement lignes={4} />
  if (isError) return <Alerte>{messageErreur(error)}</Alerte>
  return (
    <div className="space-y-4">
      <Totaux resume={data} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Carte className="space-y-3">
          <TitreCarte
            titre="Semaine par semaine"
            aide="Chaque bougie = une semaine. Verte : finit mieux qu’elle a commencé."
          />
          <GraphiqueBougies
            titre="Encaissements par semaine"
            format={formaterFCompact}
            bougies={data.semaines.map((b) => ({
              libelle: libelleJour(b.debut),
              ouverture: b.ouverture,
              cloture: b.cloture,
              haut: b.haut,
              bas: b.bas,
              moyenne: moyenneDuJour(b, data.jours),
              phrase: phraseBougie(b),
            }))}
          />
        </Carte>
        <Carte className="space-y-3">
          <TitreCarte titre="Jour par jour" aide="Touchez un point pour lire le jour." />
          <GraphiqueCourbes
            titre="Argent reçu et versé par jour"
            format={formaterFCompact}
            libelles={data.jours.map((j) => libelleJour(j.jour))}
            series={[
              { nom: 'Reçu', couleur: TEINTES.vert.teinte, valeurs: data.jours.map((j) => j.entrant) },
              { nom: 'Versé', couleur: TEINTES.indigo.teinte, valeurs: data.jours.map((j) => j.sortant) },
            ]}
            phrase={(i) => {
              const jour = data.jours[i]
              return jour ? phraseJour(jour) : ''
            }}
          />
        </Carte>
      </div>
    </div>
  )
}

function TitreCarte({ titre, aide }: { titre: string; aide: string }) {
  return (
    <div>
      <h2 className="font-semibold">{titre}</h2>
      <p className="text-xs text-muted-foreground">{aide}</p>
    </div>
  )
}

function Totaux({ resume }: { resume: ResumeArgent }) {
  const t = resume.totaux
  const chiffres = [
    { terme: 'Reçu des clients', valeur: formaterF(t.entrant), ton: 'text-succes-fonce' },
    { terme: 'Versé aux réparateurs', valeur: formaterF(t.sortant), ton: '' },
    { terme: 'Reste à BARA’CHAP', valeur: formaterF(t.net), ton: t.net < 0 ? 'text-destructive' : 'text-primary' },
  ]
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {chiffres.map((c) => (
          <Carte key={c.terme} className="space-y-1 p-4">
            <dt className="text-xs text-muted-foreground">{c.terme}</dt>
            <dd className={cn('text-xl font-bold tabular-nums sm:text-2xl', c.ton)}>{c.valeur}</dd>
          </Carte>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">
        {t.nombre} mouvement{t.nombre > 1 ? 's' : ''}
        {t.frais > 0 && ` · ${formaterF(t.frais)} de frais d’opérateur`}
        {t.annules > 0 && ` · ${t.annules} annulé${t.annules > 1 ? 's' : ''}`}
      </p>
    </div>
  )
}

function ListeTransactions() {
  const [filtres, setFiltres] = useState<FiltresTransactions>({})
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error, isFetching } = useQuery(requeteTransactions(filtres, page))
  return (
    <section className="space-y-3" aria-labelledby="titre-mouvements">
      <h2 id="titre-mouvements" className="text-lg font-bold">
        Chaque mouvement
      </h2>
      <PucesFiltre
        libelle="Sens"
        options={SENS}
        valeur={filtres.sens}
        surChoix={(sens) => {
          setFiltres({ ...filtres, sens })
          setPage(1)
        }}
      />
      <div
        role="radiogroup"
        aria-label="Moyen"
        className="defile-x -mx-4 flex gap-2 px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {MOYENS.map((moyen) => (
          <button
            key={moyen ?? 'tous'}
            type="button"
            role="radio"
            aria-checked={filtres.moyen === moyen}
            onClick={() => {
              setFiltres({ ...filtres, moyen })
              setPage(1)
            }}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-2 rounded-full pr-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              moyen ? 'pl-1.5' : 'pl-4',
              filtres.moyen === moyen
                ? 'bg-foreground text-background'
                : 'bg-card text-foreground shadow-carte hover:bg-muted',
            )}
          >
            {moyen && <LogoOperateur moyen={moyen} className="size-7" />}
            {moyen ? MOYENS_PAIEMENT[moyen] : 'Tous les moyens'}
          </button>
        ))}
      </div>
      {isPending ? (
        <Chargement lignes={5} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : data.elements.length === 0 ? (
        <EtatVide icone={Receipt} titre="Aucun mouvement" texte="Rien ne correspond à ce filtre." />
      ) : (
        <>
          <ul className="space-y-2">
            {data.elements.map((t) => (
              <li key={t.id}>
                <LigneTransaction transaction={t} />
              </li>
            ))}
          </ul>
          <PagesServeur page={page} suite={data.suite} chargement={isFetching} surPage={setPage} />
        </>
      )}
    </section>
  )
}

function LigneTransaction({ transaction: t }: { transaction: Transaction }) {
  const recu = t.sens === 'entrant'
  const annule = Boolean(t.annule_le)
  const Icone = recu ? ArrowDownLeft : ArrowUpRight
  return (
    <Carte className={cn('flex items-start gap-3 p-4', annule && 'opacity-70')}>
      <span aria-hidden className="relative shrink-0">
        <LogoOperateur moyen={t.moyen} className="size-11" />
        <span
          className={cn(
            'absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full ring-2 ring-card',
            recu ? 'bg-succes text-white' : 'bg-foreground text-background',
          )}
        >
          <Icone className="size-3" weight="bold" />
        </span>
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-semibold">
            {OBJETS_PAIEMENT[t.objet]}{' '}
            <Link
              to="/equipe/demandes/$demandeId"
              params={{ demandeId: t.demande_id }}
              className="font-mono text-xs font-normal text-muted-foreground underline-offset-2 hover:underline"
            >
              {t.demande_reference}
            </Link>
          </p>
          <p className={cn('font-bold tabular-nums', recu && 'text-succes-fonce', annule && 'line-through')}>
            {recu ? '+' : '−'} {formaterF(t.montant)}
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          {formaterDateHeure(t.cree_le)} · {MOYENS_PAIEMENT[t.moyen]}
          {t.reparateur_nom && ` · ${t.reparateur_nom}`} · saisi par {t.enregistre_par_nom}
        </p>
        {annule && (
          <p className="flex flex-wrap items-center gap-2 text-xs">
            <Pastille ton="erreur">Annulé</Pastille>
            <span className="text-muted-foreground">
              par {t.annule_par_nom ?? '—'}
              {t.annulation_motif && ` : « ${t.annulation_motif} »`}
            </span>
          </p>
        )}
      </div>
    </Carte>
  )
}
