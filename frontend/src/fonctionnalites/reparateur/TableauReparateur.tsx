/**
 * Tableau de bord du prestataire, comme une app iOS : un grand titre, le widget héros « Gains du
 * mois » en dégradé, l'interrupteur « Disponible », quatre widgets colorés, la prochaine mission
 * avec « Y aller », puis l'activité récente en liste groupée. Sur ordinateur : une grille bento.
 * Tant que le dossier n'est pas validé, une carte d'étapes dit ce qui manque.
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ClipboardText, Hammer, Lightning, Storefront, Wallet } from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { requeteOpportunites } from '@/api/opportunites'
import { requeteActivite, requeteMonProfil } from '@/api/profil-prestataire'
import {
  missionActive,
  requeteMissions,
  requeteOffresRecues,
  requetePaiements,
  requeteVisites,
  STATUTS_OFFRE_RECUE,
} from '@/api/reparateur'
import type { MonCompte } from '@/api/types'
import { CarteHero } from '@/composants/CarteHero'
import { GraphiqueBarres } from '@/composants/GraphiqueBarres'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { TuileMetier } from '@/composants/TuileMetier'
import { GrilleWidgets, Widget } from '@/composants/Widget'
import { Alerte } from '@/composants/ui/alerte'
import { ListeCarte } from '@/composants/ui/carte'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { libelleCommune } from '@/lib/geo/useCommuneProche'

import { construireActivite, estAujourdhui, grouperParPeriode, serieGains, titreProchaine } from './activite'
import { Disponibilite } from './Disponibilite'
import { EtapesValidation } from './EtapesValidation'
import { libelleDistance } from './filtres-opportunites'
import { LigneHistorique, LigneMission, LigneVisite, ProchaineMission } from './Lignes'
import { InvitationPosition } from './MaPosition'
import { PleineLargeur } from './PleineLargeur'
import { distanceMission } from './proximite'

const nombre = new Intl.NumberFormat('fr-FR')
const formatGains = (n: number) => `${nombre.format(n)} F`
/** « … » pendant le chargement, « – » sans réponse : jamais un faux zéro. */
const compteur = (requete: { data: unknown; isPending: boolean }, n: number) =>
  requete.data !== undefined ? n : requete.isPending ? '…' : '–'
const lienTout = 'text-[15px] font-semibold text-primary hover:opacity-80'

function HeroGains() {
  const { data, isPending } = useQuery(requeteActivite)
  const { donnees, gainsDuMois, missionsDuMois } = serieGains(data?.prestataire)
  return (
    <CarteHero
      className="h-full"
      titre="Gains du mois"
      valeur={isPending ? '…' : formatGains(gainsDuMois)}
      sousTitre={isPending ? undefined : `${missionsDuMois} mission${missionsDuMois > 1 ? 's' : ''} ce mois-ci`}
      enTete={
        <Link
          to="/reparateur/paiements"
          className="inline-flex h-9 items-center rounded-full bg-white/20 px-3.5 text-[13px] font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/30"
        >
          Détail
        </Link>
      }
    >
      {donnees.length > 0 && (
        <>
          {/* Plus haut sur ordinateur, où le héros a la hauteur des quatre widgets. */}
          <div className="@4xl:hidden">
            <GraphiqueBarres
              donnees={donnees}
              variante="sombre"
              titre="Gains par mois"
              format={formatGains}
              hauteur={72}
            />
          </div>
          <div className="hidden @4xl:block">
            <GraphiqueBarres
              donnees={donnees}
              variante="sombre"
              titre="Gains par mois"
              format={formatGains}
              hauteur={165}
            />
          </div>
        </>
      )}
    </CarteHero>
  )
}

export function TableauReparateur({ moi }: { moi: MonCompte }) {
  const valide = moi.reparateur?.statut === 'valide'
  const offres = useQuery({ ...requeteOffresRecues, enabled: valide })
  const missions = useQuery({ ...requeteMissions, enabled: valide })
  const visites = useQuery({ ...requeteVisites, enabled: valide })
  const paiements = useQuery({ ...requetePaiements, enabled: valide })
  const opportunites = useQuery({ ...requeteOpportunites, enabled: valide })
  const profil = useQuery(requeteMonProfil)

  const aChiffrer = (offres.data ?? []).filter((o) => o.peut_repondre)
  const aVenir = (missions.data ?? [])
    .filter(missionActive)
    .sort((a, b) => a.creneau_debut.localeCompare(b.creneau_debut))
  const duJour = aVenir.filter((m) => estAujourdhui(m.creneau_debut)).length
  const visitesAFaire = (visites.data ?? []).filter((v) => v.statut === 'planifie' || v.statut === 'accepte')
  const listeOpportunites = opportunites.data ?? []
  const nouvelles = listeOpportunites.filter((o) => !o.deja_interesse).length
  const plusProche = libelleDistance(
    Math.min(...listeOpportunites.map((o) => o.distance_km ?? Number.POSITIVE_INFINITY)),
  )
  const reste = paiements.data?.a_recevoir.reduce((somme, l) => somme + l.reste, 0)
  const historique = construireActivite(missions.data ?? [], paiements.data, offres.data ?? []).slice(0, 6)
  const historiquePret = !missions.isPending && !paiements.isPending && !offres.isPending
  const groupes = historiquePret ? grouperParPeriode(historique) : []
  const erreur = offres.error ?? missions.error ?? visites.error
  const [prochaine, ...autres] = aVenir
  const prenom = moi.utilisateur.nom.split(' ')[0]
  const sansPosition = profil.data !== undefined && profil.data.position === null

  return (
    <PleineLargeur className="@container space-y-6">
      <header className="px-1">
        <p className="text-[15px] font-medium text-muted-foreground">Bonjour</p>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight">{prenom}</h1>
      </header>

      <div className="grid grid-cols-1 gap-5 @4xl:grid-cols-12 @4xl:gap-6">
        <div className="@4xl:col-span-7">
          <HeroGains />
        </div>

        <div className="flex flex-col gap-4 @4xl:col-span-5">
          {sansPosition && <InvitationPosition />}
          <Disponibilite />
          {valide ? (
            <GrilleWidgets colonnes={2}>
              <Widget
                icone={Lightning}
                teinte="orange"
                valeur={compteur(opportunites, listeOpportunites.length)}
                libelle="Opportunités près de moi"
                sousTitre={plusProche && `La plus proche ${plusProche}`}
                enTete={nouvelles > 0 ? <Pastille ton="marque">{nouvelles} nouv.</Pastille> : undefined}
                lien={{ to: '/reparateur/opportunites' }}
              />
              <Widget
                icone={Hammer}
                teinte="bleu"
                valeur={compteur(missions, duJour)}
                libelle="Missions du jour"
                sousTitre={aVenir.length > duJour ? `${aVenir.length - duJour} à venir` : undefined}
                lien={{ to: '/reparateur/missions' }}
              />
              <Widget
                icone={Wallet}
                teinte="vert"
                valeur={reste === undefined ? '–' : formatGains(reste)}
                libelle="Paiements à recevoir"
                lien={{ to: '/reparateur/paiements' }}
              />
              <Widget
                icone={Storefront}
                teinte="violet"
                valeur={profil.data ? `${profil.data.badges.length}/5` : '–'}
                libelle="Mon profil"
                sousTitre="badges de confiance"
                lien={{ to: '/reparateur/profil' }}
              />
            </GrilleWidgets>
          ) : (
            <EtapesValidation />
          )}
        </div>

        {erreur && !offres.data && !missions.data && (
          <div className="@4xl:col-span-12">
            <Alerte>{messageErreur(erreur)}</Alerte>
          </div>
        )}

        {valide && (
          <div className="space-y-6 @4xl:col-span-7">
            <section className="space-y-2">
              <div className="flex min-h-7 items-end justify-between gap-3 px-4">
                <h2 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">À venir</h2>
                <Link to="/reparateur/missions" className={lienTout}>
                  Tout voir
                </Link>
              </div>
              {missions.isPending && <Chargement lignes={1} />}
              {missions.data && !prochaine && (
                <EtatVide
                  mascotte
                  titre="Aucune mission à venir."
                  texte="Dites « Je suis intéressé » aux besoins près de vous."
                />
              )}
              {prochaine && (
                <div className="space-y-3">
                  <ProchaineMission
                    mission={prochaine}
                    titre={titreProchaine(prochaine)}
                    distanceKm={distanceMission(profil.data?.position, prochaine)}
                  />
                  {autres.length > 0 && (
                    <ListeCarte>
                      {autres.slice(0, 3).map((mission) => (
                        <LigneMission key={mission.id} mission={mission} />
                      ))}
                    </ListeCarte>
                  )}
                </div>
              )}
            </section>

            {aChiffrer.length > 0 && (
              <ListeGroupee titre="Prix à donner">
                {aChiffrer.map((offre) => (
                  <LigneListe
                    key={offre.id}
                    visuel={<TuileMetier metier={offre.categorie} taille="sm" />}
                    titre={`${METIERS[offre.categorie]} · ${libelleCommune(offre.commune)}`}
                    sousTitre={STATUTS_OFFRE_RECUE[offre.statut]}
                    valeur={<PastilleUrgence urgence={offre.urgence} />}
                    lien={{ to: '/reparateur/consultations/$offreId', params: { offreId: offre.id } }}
                  />
                ))}
              </ListeGroupee>
            )}

            {visitesAFaire.length > 0 && (
              <section className="space-y-2">
                <h2 className="px-4 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
                  Visites de diagnostic
                </h2>
                <ListeCarte>
                  {visitesAFaire.map((visite) => (
                    <LigneVisite key={visite.id} visite={visite} />
                  ))}
                </ListeCarte>
              </section>
            )}
          </div>
        )}

        {valide && (
          <div className="space-y-4 @4xl:col-span-5">
            {!historiquePret && <Chargement lignes={2} />}
            {historiquePret && historique.length === 0 && (
              <EtatVide icone={ClipboardText} titre="Rien pour l’instant." texte="Votre activité s’affichera ici." />
            )}
            {groupes.map((groupe, index) => (
              <ListeGroupee
                key={groupe.titre}
                titre={index === 0 ? `Activité récente · ${groupe.titre}` : groupe.titre}
              >
                {groupe.lignes.map((ligne) => (
                  <LigneHistorique key={ligne.cle} ligne={ligne} avecJour={groupe.titre !== 'Aujourd’hui'} />
                ))}
              </ListeGroupee>
            ))}
          </div>
        )}
      </div>
    </PleineLargeur>
  )
}
