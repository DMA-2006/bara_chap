/**
 * Accueil de l'espace équipe (v5), en bento de widgets sur 12 colonnes :
 * - le widget héros en dégradé (volume du mois et sa tendance) à côté des tuiles « À faire » ;
 * - la carte des demandes en cours à côté de deux petites tendances ;
 * - les dernières demandes.
 */
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import { CaretRight, ChartLineUp, CheckCircle } from '@phosphor-icons/react'

import { formaterF, formaterFCompact, nomMois, requeteActiviteEquipe, serie } from '@/api/activite-equipe'
import { METIERS } from '@/api/demandes'
import { LIMITE_FILE, requeteFile } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { CarteHero } from '@/composants/CarteHero'
import { GraphiqueBarres } from '@/composants/GraphiqueBarres'
import { TEINTES } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Widget } from '@/composants/Widget'
import { Alerte } from '@/composants/ui/alerte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { EtatVide } from '@/composants/ui/etat'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { formaterDateHeure } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { CarteDemandes } from './CarteDemandes'
import { type Visuel, VISUELS_ETAPES, VISUELS_RESEAU } from './etapes'
import { compte, grouperParPeriode, LIBELLES_PERIODE } from './tableau'

const nombre = new Intl.NumberFormat('fr-FR')
const pluriel = (n: number, mot: string) => `${nombre.format(n)} ${mot}${n > 1 ? 's' : ''}`

/** Une tuile « À faire » : icône colorée, gros compteur, libellé ; ouvre la liste filtrée. */
function TuileAFaire({
  visuel,
  libelle,
  valeur,
  lien,
  attention,
}: {
  visuel: Visuel
  libelle: string
  valeur: string
  lien: LinkProps
  /** Une action attend l'équipe : un compteur non nul passe en rouge, avec un point. */
  attention?: boolean
}) {
  const alerte = attention && valeur !== '0' && valeur !== '…'
  return (
    <li>
      <Link
        {...lien}
        className="group flex h-full min-h-[118px] flex-col justify-between gap-3 rounded-2xl bg-card p-4 shadow-carte transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        <span className="flex items-start justify-between gap-2">
          <TuileIcone icone={visuel.icone} teinte={visuel.teinte} />
          {alerte ? (
            <span className="relative mt-1 flex size-2.5" aria-hidden>
              <span className="absolute inset-0 animate-ping rounded-full bg-primary/60 motion-reduce:hidden" />
              <span className="relative size-2.5 rounded-full bg-primary" />
            </span>
          ) : (
            <CaretRight
              className="size-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5"
              weight="bold"
              aria-hidden
            />
          )}
        </span>
        <span>
          <span
            className="block text-[28px] leading-none font-extrabold tracking-tight tabular-nums"
            style={{ color: alerte ? TEINTES.marque.texte : undefined }}
          >
            {valeur}
          </span>
          <span className="mt-1.5 block text-[13px] leading-snug font-semibold text-muted-foreground">{libelle}</span>
        </span>
      </Link>
    </li>
  )
}

function AFaire({ demandesATraiter, aExaminer }: { demandesATraiter?: number; aExaminer?: number }) {
  const { data: enEtude } = useQuery(requeteFile(['EN_QUALIFICATION']))
  const { data: devis } = useQuery(requeteFile(['DEVIS_ENVOYE']))
  const { data: aAffecter } = useQuery(requeteFile(['ACCEPTEE']))
  const { data: terrain } = useQuery(requeteFile(['AFFECTEE', 'EN_COURS', 'PREUVES_ENVOYEES']))
  const fichier = (file: string) => ({ to: '/equipe/demandes', search: { file } }) as const
  return (
    <section aria-labelledby="a-faire" className="flex h-full flex-col gap-3">
      <h2 id="a-faire" className="px-1 text-[19px] font-bold tracking-tight">
        À faire
      </h2>
      <ul className="echelon grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3">
        <TuileAFaire
          visuel={VISUELS_ETAPES.nouvelles!}
          libelle="À prendre en charge"
          valeur={demandesATraiter === undefined ? '…' : String(demandesATraiter)}
          attention
          lien={fichier('nouvelles')}
        />
        <TuileAFaire
          visuel={VISUELS_RESEAU.a_examiner}
          libelle="Prestataires à examiner"
          valeur={aExaminer === undefined ? '…' : String(aExaminer)}
          attention
          lien={{ to: '/equipe/reparateurs', search: { statut: 'a_examiner' } }}
        />
        <TuileAFaire
          visuel={VISUELS_ETAPES.affecter!}
          libelle="À affecter"
          valeur={compte(aAffecter?.length, LIMITE_FILE)}
          attention
          lien={fichier('affecter')}
        />
        <TuileAFaire
          visuel={VISUELS_ETAPES.etude!}
          libelle="En étude"
          valeur={compte(enEtude?.length, LIMITE_FILE)}
          lien={fichier('etude')}
        />
        <TuileAFaire
          visuel={VISUELS_ETAPES.devis!}
          libelle="Devis chez le client"
          valeur={compte(devis?.length, LIMITE_FILE)}
          lien={fichier('devis')}
        />
        <TuileAFaire
          visuel={VISUELS_ETAPES.terrain!}
          libelle="Sur le terrain"
          valeur={compte(terrain?.length, LIMITE_FILE)}
          lien={fichier('terrain')}
        />
      </ul>
    </section>
  )
}

function SqueletteLignes({ lignes }: { lignes: number }) {
  return (
    <div role="status" aria-label="Chargement…" className="divide-y">
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex animate-pulse items-center gap-3.5 px-5 py-3.5">
          <div className="size-11 rounded-[13px] bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/5 rounded-full bg-muted" />
            <div className="h-3 w-1/3 rounded-full bg-muted" />
          </div>
          <div className="h-6 w-24 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  )
}

function DernieresDemandes() {
  const { data: demandes, isPending, error } = useQuery(requeteFile(undefined))
  const groupes = grouperParPeriode((demandes ?? []).slice(0, 8), (d) => d.cree_le)

  return (
    <section className="overflow-hidden rounded-2xl bg-card shadow-carte" aria-labelledby="dernieres">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
        <h2 id="dernieres" className="text-[19px] font-bold tracking-tight">
          Dernières demandes
        </h2>
        <Link
          to="/equipe/demandes"
          search={{ file: 'toutes' }}
          className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-doux focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Tout voir <CaretRight className="size-3.5" weight="bold" aria-hidden />
        </Link>
      </div>
      {isPending && <SqueletteLignes lignes={5} />}
      {error && !demandes && (
        <div className="p-5">
          <Alerte>{messageErreur(error)}</Alerte>
        </div>
      )}
      {demandes?.length === 0 && (
        <EtatVide
          illustration="clipboard"
          titre="Aucune demande pour l’instant."
          texte="Elles s’afficheront ici."
          className="shadow-none"
        />
      )}
      {groupes.map((groupe) => (
        <div key={groupe.periode}>
          <h3 className="border-t bg-muted/50 px-5 py-1.5 text-xs font-semibold text-muted-foreground">
            {LIBELLES_PERIODE[groupe.periode]}
          </h3>
          <ul className="divide-y border-t">
            {groupe.elements.map((d) => (
              <li key={d.id}>
                <Link
                  to="/equipe/demandes/$demandeId"
                  params={{ demandeId: d.id }}
                  className="flex items-center gap-3.5 px-5 py-3.5 transition-colors duration-150 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                >
                  <TuileMetier metier={d.categorie} className="size-11 rounded-[13px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{d.entreprise_nom}</p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {METIERS[d.categorie]} · {COMMUNES[d.commune]}
                    </p>
                  </div>
                  <BadgeStatut statut={d.statut} />
                  <span className="hidden w-32 shrink-0 text-right text-xs text-muted-foreground tabular-nums sm:block">
                    {formaterDateHeure(d.cree_le)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

export function TableauDeBordEquipe({ prestataires = false }: { prestataires?: boolean }) {
  const { data: activite, error } = useQuery(requeteActiviteEquipe)
  const series = activite?.series ?? []
  const mois = series[series.length - 1]

  return (
    <section className="space-y-6">
      <EnTetePage titre="Tableau de bord" sousTitre="Tout BARA’CHAP d’un coup d’œil." />
      {error && !activite && <Alerte>{messageErreur(error)}</Alerte>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <div className="lg:col-span-5">
          {activite && mois ? (
            <CarteHero
              className="h-full"
              titre={`Devis acceptés en ${nomMois(mois.mois)}`}
              valeur={formaterF(mois.volume)}
              sousTitre={`${pluriel(mois.demandes_creees, 'demande')} · ${pluriel(mois.interventions_terminees, 'intervention')} terminée${mois.interventions_terminees > 1 ? 's' : ''}`}
              enTete={
                <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-semibold text-white">6 mois</span>
              }
            >
              <GraphiqueBarres
                variante="sombre"
                donnees={serie(series, 'volume')}
                format={formaterFCompact}
                titre="Montant des devis acceptés, par mois"
                hauteur={120}
              />
            </CarteHero>
          ) : (
            !error && (
              <div
                className="h-full min-h-[25rem] animate-pulse rounded-[26px] bg-marque opacity-60"
                role="status"
                aria-label="Chargement…"
              />
            )
          )}
        </div>

        <div className="lg:col-span-7">
          <AFaire demandesATraiter={activite?.demandes_a_traiter} aExaminer={activite?.prestataires_a_examiner} />
        </div>

        <div className="lg:col-span-8">
          <CarteDemandes prestataires={prestataires} />
        </div>

        <div className="grid content-start gap-4 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1 lg:gap-5">
          <Widget
            libelle="Demandes reçues ce mois"
            valeur={mois ? nombre.format(mois.demandes_creees) : '…'}
            icone={ChartLineUp}
            teinte="bleu"
          >
            <GraphiqueBarres
              donnees={serie(series, 'demandes_creees')}
              titre="Demandes reçues, par mois"
              hauteur={64}
            />
          </Widget>
          <Widget
            libelle="Interventions terminées"
            valeur={mois ? nombre.format(mois.interventions_terminees) : '…'}
            icone={CheckCircle}
            teinte="vert"
          >
            <GraphiqueBarres
              donnees={serie(series, 'interventions_terminees')}
              titre="Interventions terminées, par mois"
              hauteur={64}
            />
          </Widget>
        </div>

        <div className="lg:col-span-12">
          <DernieresDemandes />
        </div>
      </div>
    </section>
  )
}
