/**
 * Opportunités à proximité : les besoins publiés dans les services et les zones du prestataire,
 * du plus proche au plus loin (« à 1,2 km »), filtrés en puces (rayon, service, urgence), en
 * liste ou sur la carte intégrée (cercles approximatifs : jamais l'adresse du client).
 * « Je suis intéressé » part en ligne avec une mise à jour optimiste ; l'équipe BARA'CHAP voit
 * l'intérêt dans le dossier et consulte le prestataire si le client est partant.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  Check,
  CheckCircle,
  Clock,
  HandWaving,
  type Icon,
  ListBullets,
  LockSimple,
  MapPin,
  MapTrifold,
  NavigationArrow,
} from '@phosphor-icons/react'

import { METIERS, type Metier, type Urgence } from '@/api/demandes'
import { ErreurApi, messageErreur } from '@/api/erreurs'
import {
  CLE_OPPORTUNITES,
  type Opportunite,
  requeteOpportunites,
  retirerInteret,
  signalerInteret,
} from '@/api/opportunites'
import { requeteMonProfil } from '@/api/profil-prestataire'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { pageAdresse, usePagination } from '@/composants/ui/paginer'
import { ZonePaginee } from '@/composants/ui/pagination'
import { Pastille } from '@/composants/ui/pastille'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { cn } from '@/lib/utils'

import { adresseDepuisFiltres, filtresDepuisAdresse, type RechercheOpportunites } from './adresse-listes'
import { CarteOpportunites } from './CarteOpportunites'
import {
  type FiltresOpportunites,
  filtresActifs,
  filtrerOpportunites,
  ilYa,
  libelleDistance,
  RAYONS_KM,
  valeursPresentes,
} from './filtres-opportunites'
import { InvitationPosition } from './MaPosition'
import { PleineLargeur } from './PleineLargeur'

const URGENCES_FILTRE: readonly { valeur: Urgence; libelle: string }[] = [
  { valeur: 'critique', libelle: 'Critique' },
  { valeur: 'urgente', libelle: 'Urgente' },
  { valeur: 'normale', libelle: 'Normale' },
]

function basculer<T>(liste: readonly T[], valeur: T): T[] {
  return liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]
}

/** Une puce de filtre : appuyer l'active ou la désactive. */
function Puce({ active, surClic, children }: { active: boolean; surClic: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={surClic}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-rouge'
          : 'border-border bg-card text-foreground hover:border-foreground/20 hover:bg-muted/60',
      )}
    >
      {active && <Check className="size-3.5" weight="bold" aria-hidden />}
      {children}
    </button>
  )
}

function CarteOpportunite({ opportunite }: { opportunite: Opportunite }) {
  const clientRequetes = useQueryClient()
  const interet = useMutation({
    mutationFn: (interesse: boolean) => (interesse ? signalerInteret(opportunite.id) : retirerInteret(opportunite.id)),
    onMutate: async (interesse) => {
      await clientRequetes.cancelQueries({ queryKey: CLE_OPPORTUNITES })
      const avant = clientRequetes.getQueryData(requeteOpportunites.queryKey)
      clientRequetes.setQueryData(requeteOpportunites.queryKey, (liste) =>
        liste?.map((o) => (o.id === opportunite.id ? { ...o, deja_interesse: interesse } : o)),
      )
      return { avant }
    },
    onError: (erreur, _v, contexte) => {
      if (contexte?.avant) clientRequetes.setQueryData(requeteOpportunites.queryKey, contexte.avant)
      // Besoin fermé ou hors profil entre-temps : on relit le fil.
      if (erreur instanceof ErreurApi && erreur.statut === 409) {
        void clientRequetes.invalidateQueries({ queryKey: CLE_OPPORTUNITES })
      }
    },
  })
  const interesse = opportunite.deja_interesse

  const distance = libelleDistance(opportunite.distance_km)

  return (
    <li className="animate-apparition space-y-3.5 rounded-2xl bg-card p-4 shadow-carte sm:p-5">
      <div className="flex items-start gap-3.5">
        <TuileMetier metier={opportunite.metier} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[17px] leading-tight font-bold">{METIERS[opportunite.metier]}</p>
            {distance && (
              <Pastille ton="info" icone={NavigationArrow} taille="md">
                {distance}
              </Pastille>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden />
              {libelleCommune(opportunite.commune)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden />
              <time dateTime={opportunite.cree_le}>{ilYa(opportunite.cree_le)}</time>
            </span>
            <PastilleUrgence urgence={opportunite.urgence} />
          </p>
        </div>
      </div>
      <p className="line-clamp-3 text-[15px] leading-relaxed">{opportunite.description}</p>
      {interesse ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-succes/12 py-1.5 pr-1.5 pl-4">
          <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-succes-fonce">
            <CheckCircle className="size-5" weight="fill" aria-hidden /> Intérêt envoyé
          </span>
          <Bouton
            variante="discret"
            taille="petite"
            onClick={() => interet.mutate(false)}
            disabled={interet.isPending}
            aria-label={`Retirer mon intérêt pour ${opportunite.reference}`}
          >
            Retirer
          </Bouton>
        </div>
      ) : (
        <Bouton onClick={() => interet.mutate(true)} disabled={interet.isPending} className="w-full">
          <HandWaving className="size-5" weight="fill" aria-hidden />
          Je suis intéressé
        </Bouton>
      )}
      {interet.isError && <Alerte>{messageErreur(interet.error)}</Alerte>}
    </li>
  )
}

type Vue = 'liste' | 'carte'

/** Liste ou carte, en contrôle segmenté iOS. */
function ChoixVue({ vue, surChoix }: { vue: Vue; surChoix: (vue: Vue) => void }) {
  const options: readonly { valeur: Vue; libelle: string; icone: Icon }[] = [
    { valeur: 'liste', libelle: 'Liste', icone: ListBullets },
    { valeur: 'carte', libelle: 'Carte', icone: MapTrifold },
  ]
  return (
    <div role="tablist" aria-label="Affichage" className="flex gap-1 rounded-full bg-muted p-1">
      {options.map(({ valeur, libelle, icone: Icone }) => (
        <button
          key={valeur}
          type="button"
          role="tab"
          aria-selected={vue === valeur}
          onClick={() => surChoix(valeur)}
          className={cn(
            'flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            vue === valeur ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icone className="size-4" weight={vue === valeur ? 'fill' : 'bold'} aria-hidden />
          {libelle}
        </button>
      ))}
    </div>
  )
}

export function Opportunites({
  recherche,
  surRecherche,
}: {
  recherche: RechercheOpportunites
  surRecherche: (recherche: RechercheOpportunites) => void
}) {
  const { data, isPending, error } = useQuery(requeteOpportunites)
  const { data: profil } = useQuery(requeteMonProfil)
  const filtres = filtresDepuisAdresse(recherche)
  const vue: Vue = recherche.vue ?? 'liste'
  const versCarte = vue === 'carte' ? ('carte' as const) : undefined
  // Changer un filtre ramène à la première page ; la vue (liste ou carte) est gardée.
  const setFiltres = (changer: (f: FiltresOpportunites) => FiltresOpportunites) =>
    surRecherche(adresseDepuisFiltres(changer(filtres), versCarte))
  const setVue = (suite: Vue) => surRecherche({ ...recherche, vue: suite === 'carte' ? 'carte' : undefined })
  const liste = data ?? []
  const resultats = filtrerOpportunites(liste, filtres)
  const { tranche, mode } = usePagination(resultats, recherche.page, 12)
  const metiers = valeursPresentes(liste, 'metier')
  const actifs = filtresActifs(filtres)
  const effacer = () => surRecherche(adresseDepuisFiltres(filtresDepuisAdresse({}), versCarte))
  const sansPosition = profil !== undefined && profil.position === null

  return (
    <PleineLargeur className="@container space-y-5">
      <GrandTitre
        titre="Près de moi"
        sousTitre="Les besoins des clients, du plus proche au plus loin."
        retour={{ to: '/reparateur', libelle: 'Accueil' }}
      />

      {sansPosition && <InvitationPosition />}

      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-12 @4xl:items-start">
        <aside className="space-y-4 @4xl:sticky @4xl:top-6 @4xl:col-span-4">
          {liste.length > 0 && (
            <>
              <ChoixVue vue={vue} surChoix={setVue} />
              <BarreRecherche
                value={filtres.texte}
                onChange={(texte) => setFiltres((f) => ({ ...f, texte }))}
                delai={250}
                placeholder="Rechercher un besoin…"
              />
              <div
                role="group"
                aria-label="Filtres"
                className="-mx-4 flex gap-2 defile-x px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
              >
                {RAYONS_KM.map((rayon) => (
                  <Puce
                    key={rayon}
                    active={filtres.rayonKm === rayon}
                    surClic={() => setFiltres((f) => ({ ...f, rayonKm: f.rayonKm === rayon ? null : rayon }))}
                  >
                    {`${rayon} km`}
                  </Puce>
                ))}
                {URGENCES_FILTRE.map(({ valeur, libelle }) => (
                  <Puce
                    key={valeur}
                    active={filtres.urgences.includes(valeur)}
                    surClic={() => setFiltres((f) => ({ ...f, urgences: basculer(f.urgences, valeur) }))}
                  >
                    {libelle}
                  </Puce>
                ))}
                {metiers.length > 1 &&
                  metiers.map((metier: Metier) => (
                    <Puce
                      key={metier}
                      active={filtres.metiers.includes(metier)}
                      surClic={() => setFiltres((f) => ({ ...f, metiers: basculer(f.metiers, metier) }))}
                    >
                      {METIERS[metier]}
                    </Puce>
                  ))}
              </div>
            </>
          )}
          <p className="flex items-start gap-2.5 px-1 text-[13px] leading-relaxed text-muted-foreground">
            <LockSimple className="mt-0.5 size-4 shrink-0" weight="bold" aria-hidden />
            L’adresse du client reste cachée jusqu’à ce que BARA’CHAP vous confie la mission.
          </p>
        </aside>

        <div className="space-y-4 @4xl:col-span-8">
          {isPending && <Chargement forme="cartes" lignes={4} />}
          {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

          {data && liste.length === 0 && (
            <EtatVide
              mascotte
              titre="Aucun besoin près de vous pour l’instant."
              texte="Ajoutez des zones à votre profil pour en recevoir plus."
              action={
                <Link to="/reparateur/profil" className={variantesBouton({ variante: 'doux' })}>
                  Mes zones
                </Link>
              }
            />
          )}

          {liste.length > 0 && (
            <>
              <div className="flex min-h-9 items-center justify-between gap-3 px-1">
                <p className="text-sm font-semibold text-muted-foreground" aria-live="polite">
                  {resultats.length} besoin{resultats.length > 1 ? 's' : ''}
                  {actifs && ` sur ${liste.length}`}
                </p>
                {actifs && (
                  <Bouton variante="discret" taille="petite" onClick={effacer}>
                    Effacer les filtres
                  </Bouton>
                )}
              </div>

              {resultats.length === 0 ? (
                <EtatVide
                  illustration="magnifying-glass-tilted-left"
                  titre="Aucun besoin ne correspond."
                  texte="Élargissez le rayon ou retirez un filtre."
                  action={
                    <Bouton variante="contour" onClick={effacer}>
                      Effacer les filtres
                    </Bouton>
                  }
                />
              ) : vue === 'carte' ? (
                <CarteOpportunites opportunites={resultats} position={profil?.position ?? null} />
              ) : (
                <ZonePaginee
                  tranche={tranche}
                  mode={mode}
                  nom="besoins"
                  surPage={(page) => surRecherche({ ...recherche, page: pageAdresse(page) })}
                >
                  <ul className="echelon space-y-3">
                    {tranche.elements.map((opportunite) => (
                      <CarteOpportunite key={opportunite.id} opportunite={opportunite} />
                    ))}
                  </ul>
                </ZonePaginee>
              )}
            </>
          )}
        </div>
      </div>
    </PleineLargeur>
  )
}
