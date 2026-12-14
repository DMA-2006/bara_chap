/** Le réseau par statut (d'abord les candidatures à examiner), avec recherche et filtres. Tout vient de l'adresse. */
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CaretRight, MagnifyingGlass, UsersThree } from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { ONGLETS_RESEAU, type ReparateurInterne, requeteReseau, type StatutReparateur } from '@/api/reseau-reparateurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { formaterDate, formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { ecrireListe, filtrerReparateurs, lireListe, nombreFiltres, optionsPresentes } from '../filtres'
import { CompteurResultats, FiltresActifs, MenuFiltre } from '../PucesFiltre'
import { VISUELS_RESEAU } from '../etapes'
import { Segments } from '../Segments'
import { ENTETE_COLONNE, LIGNE_ENTETE } from '../styles'
import { AvatarPrestataire } from './AvatarPrestataire'
import { BadgeReparateur } from './BadgeReparateur'

export type RechercheReseau = {
  statut?: StatutReparateur
  q?: string
  metier?: string
  commune?: string
}

/** Colonnes du tableau sur ordinateur : réparateur, services, communes, statut, date. */
const COLONNES = 'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.5fr)_9.5rem_10rem] md:items-center'

/** La date utile : envoi du dossier pour une candidature, sinon signature du contrat. */
function dateUtile(r: ReparateurInterne, statut: StatutReparateur): string {
  if (statut === 'a_examiner') return r.envoye_le ? formaterDateHeure(r.envoye_le) : '—'
  return r.contrat_signe_le ? formaterDate(r.contrat_signe_le) : '—'
}

function LigneReparateur({ r, statut }: { r: ReparateurInterne; statut: StatutReparateur }) {
  const services = r.metiers.map((m) => METIERS[m]).join(', ')
  const communes = r.communes.map((c) => COMMUNES[c]).join(', ')
  const date = dateUtile(r, statut)
  return (
    <li>
      <Link
        to="/equipe/reparateurs/$reparateurId"
        params={{ reparateurId: r.id }}
        className={cn(
          'flex items-center gap-3.5 px-4 py-3.5 transition-colors duration-150 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none md:gap-0 md:px-0',
          COLONNES,
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5 md:pl-6">
          <AvatarPrestataire id={r.id} nom={r.nom} aPhoto={r.a_une_photo} className="size-10" />
          <div className="min-w-0 flex-1 md:pr-4">
            <p className="truncate font-semibold">{r.nom}</p>
            <p className="truncate text-[13px] text-muted-foreground tabular-nums">
              {formaterTelephone(r.telephone)}
              {!r.actif && ' · compte désactivé'}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-muted-foreground md:hidden">
              {services} · {communes}
            </p>
          </div>
          <div className="shrink-0 md:hidden">
            <BadgeReparateur statut={r.statut} />
          </div>
          <CaretRight className="size-4 shrink-0 text-muted-foreground/50 md:hidden" aria-hidden />
        </div>
        <p className="hidden truncate px-4 text-sm md:block">{services}</p>
        <p className="hidden truncate px-4 text-sm text-muted-foreground md:block" title={communes}>
          {communes}
        </p>
        <div className="hidden px-4 md:block">
          <BadgeReparateur statut={r.statut} />
        </div>
        <p className="hidden whitespace-nowrap pr-6 pl-4 text-right text-[13px] text-muted-foreground tabular-nums md:block">
          {date}
        </p>
      </Link>
    </li>
  )
}

export function ListeReparateurs({ recherche }: { recherche: RechercheReseau }) {
  const naviguer = useNavigate({ from: '/equipe/reparateurs/' })
  const statut = recherche.statut ?? 'a_examiner'
  const { data: reparateurs, isPending, error } = useQuery(requeteReseau(statut))

  const filtres = {
    q: recherche.q,
    metiers: lireListe(recherche.metier, METIERS),
    communes: lireListe(recherche.commune, COMMUNES),
  }
  const actifs = nombreFiltres(filtres) > 0
  const resultats = reparateurs ? filtrerReparateurs(reparateurs, filtres) : []
  const liste = reparateurs ?? []

  const changer = (suite: Partial<RechercheReseau>) =>
    naviguer({ search: (avant) => ({ ...avant, ...suite }), replace: true })
  const effacer = () => naviguer({ search: { statut: recherche.statut }, replace: true })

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
    ...(filtres.q ? [{ cle: 'q', libelle: `« ${filtres.q} »`, retirer: () => changer({ q: undefined }) }] : []),
  ]

  return (
    <section className="space-y-6">
      <EnTetePage titre="Réparateurs" sousTitre="Le réseau BARA’CHAP : candidatures à examiner, réparateurs validés." />

      <Segments
        libelle="Statuts"
        actif={statut}
        segments={ONGLETS_RESEAU.map((o) => ({
          cle: o.statut,
          libelle: o.libelle,
          visuel: VISUELS_RESEAU[o.statut],
          compte: reparateurs?.length,
          lien: { to: '/equipe/reparateurs', search: { ...recherche, statut: o.statut } },
        }))}
      />

      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <BarreRecherche
            value={recherche.q ?? ''}
            onChange={(q) => changer({ q: q.trim() ? q : undefined })}
            delai={250}
            placeholder="Nom, téléphone, service, commune…"
            libelle="Rechercher un réparateur"
            className="w-full lg:max-w-md lg:flex-1"
          />
          <div className="flex flex-wrap gap-2">
            <MenuFiltre
              libelle="Service"
              options={optionsPresentes(
                METIERS,
                liste.flatMap((r) => r.metiers),
                filtres.metiers,
              )}
              valeurs={filtres.metiers}
              surChangement={(v) => changer({ metier: ecrireListe(v) })}
            />
            <MenuFiltre
              libelle="Commune"
              options={optionsPresentes(
                COMMUNES,
                liste.flatMap((r) => r.communes),
                filtres.communes,
              )}
              valeurs={filtres.communes}
              surChangement={(v) => changer({ commune: ecrireListe(v) })}
            />
          </div>
        </div>
        {reparateurs && (reparateurs.length > 0 || actifs) && (
          <div className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2">
            <CompteurResultats
              nombre={resultats.length}
              total={reparateurs.length}
              singulier="réparateur"
              pluriel="réparateurs"
              filtresActifs={actifs}
            />
            <FiltresActifs puces={puces} surEffacer={effacer} />
          </div>
        )}
      </div>

      {isPending && <Chargement lignes={4} />}
      {error && !reparateurs && <Alerte>{messageErreur(error)}</Alerte>}

      {reparateurs?.length === 0 && !actifs && (
        <EtatVide
          icone={UsersThree}
          illustration="bust-in-silhouette"
          titre="Aucun réparateur ici."
          texte="Les réparateurs qui ont ce statut s’afficheront ici."
        />
      )}
      {reparateurs && resultats.length === 0 && (reparateurs.length > 0 || actifs) && (
        <EtatVide
          icone={MagnifyingGlass}
          illustration="magnifying-glass-tilted-left"
          titre="Aucun réparateur ne correspond."
          texte="Essayez un autre nom ou numéro, ou retirez un filtre."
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
            <span className={ENTETE_COLONNE}>Réparateur</span>
            <span className={ENTETE_COLONNE}>Services</span>
            <span className={ENTETE_COLONNE}>Communes</span>
            <span className={ENTETE_COLONNE}>Statut</span>
            <span className={cn(ENTETE_COLONNE, 'text-right')}>
              {statut === 'a_examiner' ? 'Dossier envoyé' : 'Contrat signé'}
            </span>
          </div>
          <ul className="divide-y">
            {resultats.map((r) => (
              <LigneReparateur key={r.id} r={r} statut={statut} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
