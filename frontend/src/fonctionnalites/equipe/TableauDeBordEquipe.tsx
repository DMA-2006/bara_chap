/**
 * Accueil de l'espace équipe (v6), en bento sur 12 colonnes :
 * - le widget héros en dégradé (devis acceptés du mois, rosace des 6 derniers mois) à côté des
 *   anneaux des files « À faire » (chaque ligne ouvre la file) ;
 * - la carte des demandes en cours à côté du donut des demandes par service ;
 * - les objectifs du mois en phrases : à travailler d'abord, puis les atteints ;
 * - les dernières demandes.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CaretRight, Check } from '@phosphor-icons/react'

import { formaterF, formaterFCompact, libelleMois, nomMois, requeteActiviteEquipe } from '@/api/activite-equipe'
import { METIERS } from '@/api/demandes'
import { LIMITE_FILE, requeteFile } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { CarteHero } from '@/composants/CarteHero'
import { Anneaux } from '@/composants/graphiques/Anneaux'
import { CarteGraphique } from '@/composants/graphiques/CarteGraphique'
import { ChiffreAnime } from '@/composants/graphiques/ChiffreAnime'
import { Donut } from '@/composants/graphiques/Donut'
import { fraction } from '@/composants/graphiques/geometrie'
import { Rosace } from '@/composants/graphiques/Rosace'
import { SqueletteGraphique } from '@/composants/graphiques/SqueletteGraphique'
import { styleMetier } from '@/composants/icones-metiers'
import { TEINTES } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { EtatVide } from '@/composants/ui/etat'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { parService } from '@/fonctionnalites/demandes/tableau-de-bord'
import { formaterDateHeure } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { CarteDemandes } from './CarteDemandes'
import { VISUELS_ETAPES, VISUELS_RESEAU } from './etapes'
import {
  compte,
  ecartIndicateur,
  formaterMesure,
  grouperParPeriode,
  type Indicateur,
  libelleCourt,
  LIBELLES_PERIODE,
  objectif,
  requeteIndicateurs,
} from './tableau'

const nombre = new Intl.NumberFormat('fr-FR')
const pluriel = (n: number, mot: string) => `${nombre.format(n)} ${mot}${n > 1 ? 's' : ''}`

/** Les files de travail en anneaux : chacune sur le total des demandes ouvertes. */
function FilesAFaire({ demandesATraiter, aExaminer }: { demandesATraiter?: number; aExaminer?: number }) {
  const enEtude = useQuery(requeteFile(['EN_QUALIFICATION'])).data
  const devis = useQuery(requeteFile(['DEVIS_ENVOYE'])).data
  const aAffecter = useQuery(requeteFile(['ACCEPTEE'])).data
  const terrain = useQuery(requeteFile(['AFFECTEE', 'EN_COURS', 'PREUVES_ENVOYEES'])).data
  const fichier = (file: string) => ({ to: '/equipe/demandes', search: { file } }) as const
  const pret =
    demandesATraiter !== undefined && enEtude && devis && aAffecter && terrain
      ? {
          nouvelles: demandesATraiter,
          etude: enEtude.length,
          devis: devis.length,
          affecter: aAffecter.length,
          terrain: terrain.length,
        }
      : null
  const total = pret ? pret.nouvelles + pret.etude + pret.devis + pret.affecter + pret.terrain : 0
  const visuel = VISUELS_RESEAU.a_examiner

  return (
    <CarteGraphique titre="À faire" retard={60} className="h-full">
      {pret ? (
        <Anneaux
          titre="Demandes ouvertes, par étape"
          centre={
            <>
              <ChiffreAnime valeur={total} className="text-[22px] leading-none font-extrabold tracking-tight" />
              <span className="mt-0.5 text-[11px] font-semibold text-muted-foreground">ouvertes</span>
            </>
          }
          anneaux={[
            { cle: 'nouvelles', libelle: 'À prendre en charge', n: pret.nouvelles, valeur: String(pret.nouvelles) },
            { cle: 'etude', libelle: 'En étude', n: pret.etude, valeur: compte(pret.etude, LIMITE_FILE) },
            { cle: 'devis', libelle: 'Devis chez le client', n: pret.devis, valeur: compte(pret.devis, LIMITE_FILE) },
            { cle: 'affecter', libelle: 'À affecter', n: pret.affecter, valeur: compte(pret.affecter, LIMITE_FILE) },
            { cle: 'terrain', libelle: 'Sur le terrain', n: pret.terrain, valeur: compte(pret.terrain, LIMITE_FILE) },
          ].map(({ cle, libelle, n, valeur }) => ({
            libelle,
            valeur,
            part: fraction(n, total),
            couleur: TEINTES[VISUELS_ETAPES[cle]?.teinte ?? 'gris'].teinte,
            lien: fichier(cle),
          }))}
        />
      ) : (
        <SqueletteGraphique lignes={5} />
      )}
      <Link
        to="/equipe/reparateurs"
        search={{ statut: 'a_examiner' }}
        className="group mt-3 flex min-h-12 items-center gap-3 rounded-xl border-t px-2 pt-3 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <TuileIcone icone={visuel.icone} teinte={visuel.teinte} taille="sm" />
        <span className="flex-1 text-[13px] font-semibold text-muted-foreground">Prestataires à examiner</span>
        <span
          className="text-[17px] font-extrabold tabular-nums"
          style={{ color: aExaminer ? TEINTES.marque.texte : undefined }}
        >
          {aExaminer ?? '…'}
        </span>
        <CaretRight className="size-3.5 text-muted-foreground/50" weight="bold" aria-hidden />
      </Link>
    </CarteGraphique>
  )
}

/** Les demandes récentes (une page du back au plus) réparties par service. */
function DonutServices() {
  const { data: demandes } = useQuery(requeteFile(undefined))
  const services = parService(demandes ?? [])
  return (
    <CarteGraphique
      titre="Par service"
      sousTitre={
        demandes && demandes.length >= LIMITE_FILE ? `Les ${LIMITE_FILE} dernières demandes` : 'Toutes les demandes'
      }
      retard={120}
      className="h-full"
    >
      {!demandes ? (
        <SqueletteGraphique lignes={4} />
      ) : services.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aucune demande pour l’instant.</p>
      ) : (
        <Donut
          titre="Demandes par service"
          parts={services.map(({ metier, nombre: n }) => ({
            libelle: METIERS[metier],
            valeur: n,
            couleur: styleMetier(metier).teinte,
          }))}
        />
      )}
    </CarteGraphique>
  )
}

/**
 * Les objectifs du mois, sans graphique : ceux à travailler d'abord, en phrases (valeur,
 * objectif, ce qui manque), puis ceux atteints en petites étiquettes cochées.
 */
function ObjectifsDuMois() {
  const { data, error } = useQuery(requeteIndicateurs)
  if (error && !data) return null
  const indicateurs = data?.indicateurs ?? []
  const aTravailler = indicateurs.filter((i) => i.atteint === false)
  const atteints = indicateurs.filter((i) => i.atteint === true)
  const sansDonnee = indicateurs.filter((i) => i.atteint === null)
  return (
    <CarteGraphique
      titre="Objectifs du mois"
      sousTitre={data ? `${nomMois(data.mois)}${data.mois_en_cours ? ', provisoire' : ''}` : undefined}
      retard={160}
    >
      {data ? (
        <div className="space-y-5">
          <p className="text-[15px]">
            <strong className="text-[22px] font-extrabold tabular-nums">{atteints.length}</strong>
            <span className="text-muted-foreground"> sur {indicateurs.length} atteints</span>
          </p>
          {aTravailler.length > 0 && (
            <section aria-labelledby="objectifs-a-travailler" className="space-y-2">
              <h3 id="objectifs-a-travailler" className="text-[13px] font-semibold text-attention-fonce">
                À travailler
              </h3>
              <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {aTravailler.map((i) => (
                  <LigneObjectif key={i.cle} indicateur={i} />
                ))}
              </ul>
            </section>
          )}
          {atteints.length > 0 && (
            <section aria-labelledby="objectifs-atteints" className="space-y-2">
              <h3 id="objectifs-atteints" className="text-[13px] font-semibold text-succes-fonce">
                Atteints
              </h3>
              <ul className="flex flex-wrap gap-2">
                {atteints.map((i) => (
                  <EtiquetteObjectif key={i.cle} indicateur={i} />
                ))}
              </ul>
            </section>
          )}
          {sansDonnee.length > 0 && (
            <p className="text-[13px] text-muted-foreground">
              Pas encore de donnée : {sansDonnee.map((i) => libelleCourt(i)).join(', ')}.
            </p>
          )}
        </div>
      ) : (
        <div role="status" aria-label="Chargement…" className="grid animate-pulse gap-2 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-[72px] rounded-2xl bg-muted" />
          ))}
        </div>
      )}
    </CarteGraphique>
  )
}

/** « Demandes reçues · 14 — Objectif : au moins 60 — Encore 46 ». */
function LigneObjectif({ indicateur: i }: { indicateur: Indicateur }) {
  const valeur = i.valeur === null ? '–' : formaterMesure(i.valeur, i.unite)
  return (
    <li className="rounded-2xl bg-attention/10 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate font-semibold" title={i.libelle}>
          {libelleCourt(i)}
        </span>
        <span className="shrink-0 text-lg font-extrabold tabular-nums">{valeur}</span>
      </div>
      <p className="text-[13px] text-muted-foreground">
        {objectif(i)} · <span className="font-semibold text-attention-fonce">{ecartIndicateur(i)}</span>
      </p>
    </li>
  )
}

function EtiquetteObjectif({ indicateur: i }: { indicateur: Indicateur }) {
  return (
    <li
      title={`${i.libelle} · ${objectif(i)}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-succes/12 py-1.5 pr-3 pl-2 text-[13px] text-succes-fonce"
    >
      <Check className="size-4" weight="bold" aria-hidden />
      <span className="font-medium">{libelleCourt(i)}</span>
      {i.valeur !== null && <span className="font-bold tabular-nums">{formaterMesure(i.valeur, i.unite)}</span>}
    </li>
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
        <div className="animate-apparition lg:col-span-6">
          {activite && mois ? (
            <CarteHero
              className="h-full"
              titre={`Devis acceptés en ${nomMois(mois.mois)}`}
              valeur={<ChiffreAnime valeur={mois.volume} format={formaterF} />}
              sousTitre={`${pluriel(mois.demandes_creees, 'demande')} · ${pluriel(mois.interventions_terminees, 'intervention')} terminée${mois.interventions_terminees > 1 ? 's' : ''}`}
              cote={
                <Rosace
                  variante="sombre"
                  donnees={series.map((m) => ({ libelle: libelleMois(m.mois).replace('.', ''), valeur: m.volume }))}
                  format={formaterFCompact}
                  titre="Montant des devis acceptés, par mois"
                />
              }
            />
          ) : (
            !error && (
              <div
                className="h-full min-h-[15rem] animate-pulse rounded-[26px] bg-marque opacity-60"
                role="status"
                aria-label="Chargement…"
              />
            )
          )}
        </div>

        <div className="lg:col-span-6">
          <FilesAFaire demandesATraiter={activite?.demandes_a_traiter} aExaminer={activite?.prestataires_a_examiner} />
        </div>

        <div className="lg:col-span-8">
          <CarteDemandes prestataires={prestataires} />
        </div>

        <div className="lg:col-span-4">
          <DonutServices />
        </div>

        <div className="lg:col-span-12">
          <ObjectifsDuMois />
        </div>

        <div className="lg:col-span-12">
          <DernieresDemandes />
        </div>
      </div>
    </section>
  )
}
