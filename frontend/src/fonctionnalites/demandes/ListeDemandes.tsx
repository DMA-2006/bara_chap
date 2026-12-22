/**
 * Mes demandes (v5) : recherche, puces d'avancement et de service, puis une liste groupée iOS
 * (service en tuile colorée, référence et commune, pastille d'état). Les filtres vivent dans
 * l'adresse pour survivre au retour arrière.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CloudArrowUp, Plus } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { type Demande, type Metier, METIERS, requeteDemandes } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { pageAdresse, usePagination } from '@/composants/ui/paginer'
import { ZonePaginee } from '@/composants/ui/pagination'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { BadgeStatut } from './BadgeStatut'
import { correspondEtat, type Etat, ETATS, filtrerDemandes, type FiltresDemandes, filtresActifs } from './filtres'
import { useEnvoisDemandes } from './suivi'

/** Une demande gardée sur le téléphone, pas encore reçue par BARA'CHAP. */
export function DemandeEnAttente({ envoi, fichiers }: { envoi: Envoi; fichiers: number }) {
  const refusee = envoi.etat === 'refuse'
  return (
    <li className="space-y-3 rounded-2xl border-2 border-dashed border-info/30 bg-card p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 animate-pulse items-center justify-center rounded-[12px] bg-info/12 text-info-fonce">
          <CloudArrowUp className="size-5" weight="fill" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{envoi.libelle}</p>
          <p className="text-[13px] text-muted-foreground">
            {refusee ? 'Refusée' : 'En attente d’envoi'}
            {fichiers > 0 && ` · ${fichiers} fichier${fichiers > 1 ? 's' : ''} joint${fichiers > 1 ? 's' : ''}`}
          </p>
        </div>
      </div>
      {refusee ? (
        <>
          <Alerte>{envoi.erreur?.message}</Alerte>
          <Bouton variante="contour" taille="petite" onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}>
            Retirer
          </Bouton>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">Elle part toute seule dès que le réseau revient.</p>
      )}
    </li>
  )
}

/** Une ligne de la liste : le devis n'est lu que pour « devis envoyé » (il peut cacher un accord). */
export function LigneDemande({ demande, avecReference = false }: { demande: Demande; avecReference?: boolean }) {
  const { data: devis = [] } = useQuery({
    ...requeteDevisClient(demande.id),
    enabled: demande.statut === 'DEVIS_ENVOYE',
  })
  const statut = statutAffiche(demande.statut, devis)
  return (
    <LigneListe
      visuel={<TuileMetier metier={demande.categorie} taille="md" className="size-11 rounded-[13px]" />}
      titre={<span className="line-clamp-1">{demande.description}</span>}
      sousTitre={
        <span className="mt-1 flex min-w-0 items-center gap-2">
          {/* Au téléphone, la pastille passe sous le titre pour lui laisser la place. */}
          <BadgeStatut statut={statut} className="sm:hidden" />
          <span className="min-w-0 truncate">
            <span className="font-semibold text-foreground/80">{METIERS[demande.categorie]}</span>
            {avecReference && ` · ${demande.reference}`}
            {` · ${COMMUNES[demande.commune].replace(/^Abidjan · /, '')} · ${jourCourt.format(new Date(demande.cree_le))}`}
          </span>
        </span>
      }
      valeur={<BadgeStatut statut={statut} className="hidden sm:inline-flex" />}
      lien={{ to: '/client/demandes/$demandeId', params: { demandeId: demande.id } }}
      className="[&_.separateur]:min-h-[72px]"
    />
  )
}

/** Une puce de filtre : rouge plein quand elle est choisie. */
function Puce({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={cn(
        'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-all duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        actif ? 'bg-primary text-white shadow-rouge' : 'bg-card text-foreground/75 shadow-carte hover:text-foreground',
      )}
    >
      {children}
    </button>
  )
}

/** « 10 déc. » : la date courte d'une ligne. */
const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Africa/Abidjan' })

const rangeePuces = '-mx-4 flex gap-2 defile-x px-4 py-1 sm:mx-0 sm:px-0 lg:flex-wrap'

export function ListeDemandes({
  filtres,
  surFiltres,
}: {
  filtres: FiltresDemandes
  surFiltres: (filtres: FiltresDemandes) => void
}) {
  const { data: demandes, isPending, isError, error, refetch } = useQuery(requeteDemandes)
  const { enAttente, fichiersDe } = useEnvoisDemandes()
  const etat = filtres.etat ?? 'en_cours'
  // Changer un filtre ramène à la première page.
  const changer = (suite: Partial<FiltresDemandes>) => surFiltres({ ...filtres, page: undefined, ...suite })

  const toutes = demandes ?? []
  const visibles = filtrerDemandes(toutes, filtres)
  // Les puces de service : ceux des demandes de l'avancement choisi (et celui déjà filtré).
  const services = (Object.keys(METIERS) as Metier[]).filter(
    (m) => m === filtres.service || toutes.some((d) => d.categorie === m && correspondEtat(d, etat)),
  )
  const actifs = filtresActifs(filtres)
  const { tranche, mode } = usePagination(visibles, filtres.page)

  return (
    <section className="space-y-5">
      <GrandTitre
        retour={{ to: '/client', libelle: 'Accueil' }}
        titre="Mes demandes"
        action={
          <Link
            to="/client/demandes/nouvelle"
            aria-label="Exposer un besoin"
            className={cn(variantesBouton({ variante: 'marque', taille: 'icone' }))}
          >
            <Plus className="size-5" weight="bold" aria-hidden />
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start lg:gap-8">
        <aside className="space-y-3 lg:sticky lg:top-6 lg:col-span-4 lg:space-y-4">
          <BarreRecherche
            value={filtres.q ?? ''}
            onChange={(q) => changer({ q: q.trim() ? q : undefined })}
            delai={250}
            placeholder="Rechercher : fuite, Cocody…"
            libelle="Rechercher dans mes demandes"
          />
          <div role="group" aria-label="Avancement" className={rangeePuces}>
            {(Object.entries(ETATS) as [Etat, string][]).map(([cle, libelle]) => {
              const actif = etat === cle
              return (
                <Puce key={cle} actif={actif} onClick={() => changer({ etat: cle === 'en_cours' ? undefined : cle })}>
                  {libelle}
                  {demandes && (
                    <span
                      className={cn(
                        'min-w-5 rounded-full px-1.5 text-xs tabular-nums',
                        actif ? 'bg-white/25' : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {toutes.filter((d) => correspondEtat(d, cle)).length}
                    </span>
                  )}
                </Puce>
              )
            })}
          </div>
          {(services.length > 1 || filtres.service) && (
            <div role="group" aria-label="Service" className={rangeePuces}>
              <Puce actif={!filtres.service} onClick={() => changer({ service: undefined })}>
                Tous
              </Puce>
              {services.map((m) => (
                <Puce
                  key={m}
                  actif={filtres.service === m}
                  onClick={() => changer({ service: filtres.service === m ? undefined : m })}
                >
                  <TuileMetier metier={m} taille="xs" className="-ml-2 size-6 rounded-full" />
                  {METIERS[m]}
                </Puce>
              ))}
            </div>
          )}
        </aside>

        <div className="min-w-0 space-y-4 lg:col-span-8">
          {enAttente.length > 0 && !actifs && (
            <ul className="space-y-3">
              {enAttente.map((envoi) => (
                <DemandeEnAttente key={envoi.cle_envoi} envoi={envoi} fichiers={fichiersDe(envoi)} />
              ))}
            </ul>
          )}

          {isPending && <Chargement />}
          {isError && !demandes && (
            <div className="space-y-3">
              <Alerte>{messageErreur(error)}</Alerte>
              <Bouton variante="contour" onClick={() => void refetch()}>
                Réessayer
              </Bouton>
            </div>
          )}

          {demandes && visibles.length === 0 && (filtres.q || filtres.service) && (
            <EtatVide
              illustration="magnifying-glass-tilted-left"
              titre="Aucun résultat"
              texte={filtres.q ? <>Rien pour « {filtres.q} ».</> : 'Rien avec ces filtres.'}
              action={
                <Bouton variante="contour" taille="petite" onClick={() => surFiltres({})}>
                  Effacer les filtres
                </Bouton>
              }
            />
          )}

          {demandes && visibles.length === 0 && !filtres.q && !filtres.service && (
            <EtatVide
              mascotte
              titre={etat === 'terminees' ? 'Aucune demande terminée' : 'Aucune demande pour l’instant'}
              texte="Vos demandes s’afficheront ici."
              action={
                etat === 'terminees' ? (
                  <Bouton variante="contour" taille="petite" onClick={() => surFiltres({})}>
                    Voir les demandes en cours
                  </Bouton>
                ) : (
                  <Link to="/client/demandes/nouvelle" className={variantesBouton({ taille: 'petite' })}>
                    <Plus className="size-4" aria-hidden /> Exposer un besoin
                  </Link>
                )
              }
            />
          )}

          {visibles.length > 0 && (
            <ZonePaginee
              tranche={tranche}
              mode={mode}
              nom="demandes"
              surPage={(page) => changer({ page: pageAdresse(page) })}
            >
              <ListeGroupee
                titre={
                  <span role="status">
                    {visibles.length} demande{visibles.length > 1 ? 's' : ''}
                  </span>
                }
              >
                {tranche.elements.map((demande) => (
                  <LigneDemande key={demande.id} demande={demande} />
                ))}
              </ListeGroupee>
            </ZonePaginee>
          )}
        </div>
      </div>
    </section>
  )
}
