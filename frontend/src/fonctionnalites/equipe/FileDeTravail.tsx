import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CaretRight, MagnifyingGlass, Tray } from '@phosphor-icons/react'

import { METIERS, STATUTS, type Statut, URGENCES, type Urgence } from '@/api/demandes'
import { type DemandeInterne, FILES_DE_TRAVAIL, LIMITE_FILE, requeteFile } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { ecrireListe, filtrerDemandes, lireListe, nombreFiltres, optionsPresentes } from './filtres'
import { CompteurResultats, FiltresActifs, MenuFiltre } from './PucesFiltre'
import { VISUELS_ETAPES } from './etapes'
import { Segments } from './Segments'
import { ENTETE_COLONNE, LIGNE_ENTETE } from './styles'

/** Ce que l'adresse garde : l'étape, la recherche et les filtres (listes séparées par des virgules). */
export type RechercheFile = {
  file?: string
  q?: string
  metier?: string
  commune?: string
  urgence?: string
  statut?: string
}

const LIBELLES_URGENCE = Object.fromEntries(
  (Object.keys(URGENCES) as Urgence[]).map((u) => [u, URGENCES[u].libelle]),
) as Record<Urgence, string>
const LIBELLES_STATUT = Object.fromEntries(
  (Object.keys(STATUTS) as Statut[]).map((s) => [s, STATUTS[s].libelle]),
) as Record<Statut, string>

/** Colonnes du tableau sur ordinateur : demande, lieu, urgence, statut, date. */
const COLONNES = 'md:grid md:grid-cols-[minmax(0,2.4fr)_minmax(0,1.1fr)_7.5rem_11.5rem_10rem] md:items-center'

function LigneDemande({ demande }: { demande: DemandeInterne }) {
  return (
    <li>
      <Link
        to="/equipe/demandes/$demandeId"
        params={{ demandeId: demande.id }}
        className={cn(
          'flex items-start gap-3.5 px-4 py-4 transition-colors duration-150 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none md:gap-0 md:px-0 md:py-3.5',
          COLONNES,
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3.5 md:items-center md:pl-6">
          <TuileMetier metier={demande.categorie} className="size-10 rounded-xl" />
          <div className="min-w-0 flex-1 md:pr-4">
            <p className="flex items-baseline gap-2">
              <span className="truncate font-semibold">{demande.entreprise_nom}</span>
              <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums md:inline">
                {demande.reference}
              </span>
            </p>
            <p className="line-clamp-2 text-sm text-muted-foreground md:line-clamp-1">{demande.description}</p>
            {/* Au téléphone, le reste des colonnes passe sous le texte. */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 md:hidden">
              <PastilleUrgence urgence={demande.urgence} />
              <BadgeStatut statut={demande.statut} />
              <span className="text-xs text-muted-foreground">
                {demande.reference} · {COMMUNES[demande.commune]} · {formaterDateHeure(demande.cree_le)}
              </span>
            </div>
          </div>
          <CaretRight className="mt-3 size-4 shrink-0 text-muted-foreground/50 md:hidden" aria-hidden />
        </div>
        <div className="hidden min-w-0 px-4 text-sm md:block">
          <p className="truncate">{COMMUNES[demande.commune]}</p>
          <p className="truncate text-xs text-muted-foreground">{METIERS[demande.categorie]}</p>
        </div>
        <div className="hidden px-4 md:block">
          <PastilleUrgence urgence={demande.urgence} toujours />
        </div>
        <div className="hidden px-4 md:block">
          <BadgeStatut statut={demande.statut} />
        </div>
        <p className="hidden whitespace-nowrap pr-6 pl-4 text-right text-[13px] text-muted-foreground tabular-nums md:block">
          {formaterDateHeure(demande.cree_le)}
        </p>
      </Link>
    </li>
  )
}

/** Demandes à traiter, par étape, avec recherche et filtres. Tout vient de l'adresse. */
export function FileDeTravail({ recherche }: { recherche: RechercheFile }) {
  const naviguer = useNavigate({ from: '/equipe/demandes/' })
  const onglet = FILES_DE_TRAVAIL.find((f) => f.cle === recherche.file) ?? FILES_DE_TRAVAIL[0]!
  const { data: demandes, isPending, error } = useQuery(requeteFile(onglet.statuts))

  const filtres = {
    q: recherche.q,
    metiers: lireListe(recherche.metier, METIERS),
    communes: lireListe(recherche.commune, COMMUNES),
    urgences: lireListe(recherche.urgence, URGENCES),
    statuts: lireListe(recherche.statut, STATUTS),
  }
  const actifs = nombreFiltres(filtres) > 0
  const resultats = demandes ? filtrerDemandes(demandes, filtres) : []
  // Plusieurs statuts possibles seulement dans « Toutes » et « Sur le terrain ».
  const statutsPossibles = onglet.statuts === undefined || onglet.statuts.length > 1
  const liste = demandes ?? []

  const changer = (suite: Partial<RechercheFile>) =>
    naviguer({ search: (avant) => ({ ...avant, ...suite }), replace: true })
  const effacer = () => naviguer({ search: { file: recherche.file }, replace: true })

  const puces = [
    ...filtres.metiers.map((m) => ({
      cle: `m-${m}`,
      libelle: METIERS[m],
      retirer: () => changer({ metier: ecrireListe(filtres.metiers.filter((x) => x !== m)) }),
    })),
    ...filtres.communes.map((c) => ({
      cle: `c-${c}`,
      libelle: COMMUNES[c],
      retirer: () => changer({ commune: ecrireListe(filtres.communes.filter((x) => x !== c)) }),
    })),
    ...filtres.urgences.map((u) => ({
      cle: `u-${u}`,
      libelle: LIBELLES_URGENCE[u],
      retirer: () => changer({ urgence: ecrireListe(filtres.urgences.filter((x) => x !== u)) }),
    })),
    ...filtres.statuts.map((s) => ({
      cle: `s-${s}`,
      libelle: LIBELLES_STATUT[s],
      retirer: () => changer({ statut: ecrireListe(filtres.statuts.filter((x) => x !== s)) }),
    })),
    ...(filtres.q ? [{ cle: 'q', libelle: `« ${filtres.q} »`, retirer: () => changer({ q: undefined }) }] : []),
  ]

  return (
    <section className="space-y-6">
      <EnTetePage titre="Demandes" sousTitre="Les besoins des clients, étape par étape : étude, devis, intervention." />

      <Segments
        libelle="Étapes"
        actif={onglet.cle}
        segments={FILES_DE_TRAVAIL.map((f) => ({
          cle: f.cle,
          libelle: f.libelle,
          visuel: VISUELS_ETAPES[f.cle] ?? VISUELS_ETAPES.toutes!,
          compte: demandes?.length,
          // L'étape change, la recherche reste ; le filtre de statut n'a de sens que dans l'étape.
          lien: { to: '/equipe/demandes', search: { ...recherche, file: f.cle, statut: undefined } },
        }))}
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <BarreRecherche
            value={recherche.q ?? ''}
            onChange={(q) => changer({ q: q.trim() ? q : undefined })}
            delai={250}
            placeholder="Numéro, client, description, commune, téléphone…"
            libelle="Rechercher une demande"
            className="w-full lg:max-w-md lg:flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <MenuFiltre
              libelle="Service"
              options={optionsPresentes(
                METIERS,
                liste.map((d) => d.categorie),
                filtres.metiers,
              )}
              valeurs={filtres.metiers}
              surChangement={(v) => changer({ metier: ecrireListe(v) })}
            />
            <MenuFiltre
              libelle="Commune"
              options={optionsPresentes(
                COMMUNES,
                liste.map((d) => d.commune),
                filtres.communes,
              )}
              valeurs={filtres.communes}
              surChangement={(v) => changer({ commune: ecrireListe(v) })}
            />
            <MenuFiltre
              libelle="Urgence"
              options={optionsPresentes(
                LIBELLES_URGENCE,
                liste.map((d) => d.urgence),
                filtres.urgences,
              )}
              valeurs={filtres.urgences}
              surChangement={(v) => changer({ urgence: ecrireListe(v) })}
            />
            {statutsPossibles && (
              <MenuFiltre
                libelle="Statut"
                options={optionsPresentes(
                  LIBELLES_STATUT,
                  liste.map((d) => d.statut),
                  filtres.statuts,
                )}
                valeurs={filtres.statuts}
                surChangement={(v) => changer({ statut: ecrireListe(v) })}
              />
            )}
          </div>
        </div>
        {demandes && (demandes.length > 0 || actifs) && (
          <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2">
            <CompteurResultats
              nombre={resultats.length}
              total={demandes.length}
              singulier="demande"
              pluriel="demandes"
              filtresActifs={actifs}
              complement={
                demandes.length >= LIMITE_FILE ? `recherche parmi les ${demandes.length} plus récentes` : undefined
              }
            />
            <FiltresActifs puces={puces} surEffacer={effacer} />
          </div>
        )}
      </div>

      {isPending && <Chargement lignes={5} />}
      {error && !demandes && <Alerte>{messageErreur(error)}</Alerte>}

      {demandes?.length === 0 && !actifs && (
        <EtatVide
          icone={Tray}
          illustration="clipboard"
          titre="Rien dans cette file."
          texte="Les demandes arrivées à cette étape s’afficheront ici."
        />
      )}
      {demandes && resultats.length === 0 && (demandes.length > 0 || actifs) && (
        <EtatVide
          icone={MagnifyingGlass}
          illustration="magnifying-glass-tilted-left"
          titre="Aucune demande ne correspond."
          texte="Essayez un autre mot, ou retirez un filtre."
          action={
            <Bouton variante="contour" onClick={effacer}>
              Effacer les filtres
            </Bouton>
          }
        />
      )}

      {resultats.length > 0 && (
        <div className="rounded-2xl bg-card shadow-carte">
          <div className={cn(LIGNE_ENTETE, COLONNES)} aria-hidden>
            <span className={ENTETE_COLONNE}>Demande</span>
            <span className={ENTETE_COLONNE}>Lieu</span>
            <span className={ENTETE_COLONNE}>Urgence</span>
            <span className={ENTETE_COLONNE}>Statut</span>
            <span className={cn(ENTETE_COLONNE, 'text-right')}>Reçue</span>
          </div>
          <ul className="divide-y">
            {resultats.map((demande) => (
              <LigneDemande key={demande.id} demande={demande} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
