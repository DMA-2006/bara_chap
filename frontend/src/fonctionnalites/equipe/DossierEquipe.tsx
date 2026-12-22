/**
 * Un dossier vu par l'équipe : la panne, le client, les réparateurs consultés et les devis.
 *
 * Le parcours : prendre en charge → consulter un ou plusieurs réparateurs → choisir une
 * offre chiffrée → fixer le prix client (marge contrôlée par le serveur) → envoyer le devis.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowCounterClockwise, Buildings, CalendarDots, Hash, Phone, Sparkle, User } from '@phosphor-icons/react'
import { useState } from 'react'

import { requeteInterets } from '@/api/activite-equipe'
import { CLE_DEMANDES, METIERS, requetePieces, URGENCES } from '@/api/demandes'
import {
  prendreEnCharge,
  relancer,
  requeteDemandeInterne,
  requeteDevis,
  requeteDistancesPrestataires,
  requeteOffres,
} from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, ListeCarte, Rubrique } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { CENTRES_COMMUNES } from '@/lib/geo/centres-communes'
import { useEnvois } from '@/lib/reseau'
import { cn } from '@/lib/utils'

import { indexDistances } from './carte'
import { ConsulterReparateur } from './ConsulterReparateur'
import { HistoriqueDevis } from './HistoriqueDevis'
import { LieuDemande, type PrestataireSurCarte } from './LieuDemande'
import { LigneInfo } from './LigneInfo'
import { ListeOffres } from './ListeOffres'
import { PrestatairesInteresses } from './PrestatairesInteresses'
import { PreparerDevis } from './PreparerDevis'
import { SuiviEnDirect } from '@/fonctionnalites/suivi/SuiviEnDirect'

import { SectionAffectation } from './SectionAffectation'
import { SectionPaiements } from './SectionPaiements'

/** Action d'un clic sur le dossier (prise en charge, relance), puis relecture. */
function useActionDossier(demandeId: string, action: (id: string) => Promise<unknown>) {
  const clientRequetes = useQueryClient()
  return useMutation({
    mutationFn: () => action(demandeId),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_DEMANDES }),
  })
}

const RETOUR = { to: '/equipe/demandes', libelle: 'Demandes' } as const

export function DossierEquipe({ demandeId, moi }: { demandeId: string; moi: MonCompte }) {
  const { data: demande, isPending, error } = useQuery(requeteDemandeInterne(demandeId))
  const enEtude = demande?.statut === 'EN_QUALIFICATION'
  const { data: offres = [] } = useQuery({ ...requeteOffres(demandeId), enabled: demande?.statut !== 'NOUVELLE' })
  const { data: devis = [] } = useQuery({ ...requeteDevis(demandeId), enabled: demande?.statut !== 'NOUVELLE' })
  const { data: pieces = [] } = useQuery(requetePieces(demandeId))
  const { data: interets = [] } = useQuery(requeteInterets(demandeId))
  const messagesEnAttente = useEnvois().filter((e) => e.demande_id === demandeId && e.nature === 'message')
  const [consultation, setConsultation] = useState(false)
  const [interesse, setInteresse] = useState<string>()
  const [offreChoisie, setOffreChoisie] = useState<string>()
  // Distances depuis le lieu (ou le centre de la commune, sans point GPS) : positions publiées, arrondies.
  const point =
    demande && demande.latitude !== null && demande.longitude !== null
      ? { latitude: demande.latitude, longitude: demande.longitude }
      : null
  const origine = point ?? (demande ? CENTRES_COMMUNES[demande.commune] : CENTRES_COMMUNES.plateau)
  const { data: annuaire = [] } = useQuery({
    ...requeteDistancesPrestataires(origine.latitude, origine.longitude),
    enabled: demande !== undefined,
  })
  const priseEnCharge = useActionDossier(demandeId, prendreEnCharge)
  const relance = useActionDossier(demandeId, relancer)

  if (isPending) return <Chargement lignes={4} />
  if (!demande) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Dossier" retour={RETOUR} />
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  }

  // Réparateur retiré après acceptation : on en consulte un autre sans refaire le devis.
  const remplacement =
    demande.statut === 'ACCEPTEE' && !offres.some((o) => o.type === 'initial' && o.statut === 'retenue')
  const consultationOuverte = enEtude || remplacement
  const offre = enEtude ? offres.find((o) => o.id === offreChoisie && o.statut === 'proposee') : undefined
  const role = moi.utilisateur.role
  const photos = pieces.filter((p) => p.type === 'photo')
  const vocaux = pieces.filter((p) => p.type === 'vocal')
  const distances = indexDistances(annuaire, point === null)
  // Sur la mini carte : les prestataires intéressés ou consultés dont la position publiée est connue.
  const concernes = new Set([
    ...interets.map((i) => i.reparateur_id),
    ...offres.filter((o) => o.statut !== 'refusee').map((o) => o.reparateur_id),
  ])
  const prestatairesCarte: PrestataireSurCarte[] = annuaire.flatMap((p) =>
    concernes.has(p.id) && p.position_approx
      ? [{ id: p.id, nom: p.nom, point: p.position_approx, distance: distances.get(p.id) }]
      : [],
  )

  return (
    <article className="space-y-6">
      <EnTetePage
        retour={RETOUR}
        etiquette={
          <div className="flex flex-wrap items-center gap-2">
            <BadgeStatut statut={demande.statut} />
            <PastilleUrgence urgence={demande.urgence} toujours />
          </div>
        }
        titre={demande.entreprise_nom}
        sousTitre={
          <>
            {demande.reference} · {METIERS[demande.categorie]} · {URGENCES[demande.urgence].libelle} · reçue le{' '}
            {formaterDateHeure(demande.cree_le)}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-7">
          {demande.statut === 'NOUVELLE' && (
            <Carte className="space-y-4 bg-marque text-white shadow-rouge">
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-white/20 ring-1 ring-white/25">
                  <Sparkle className="size-5" weight="fill" aria-hidden />
                </span>
                <div className="space-y-1">
                  <h2 className="text-[17px] font-bold">Nouvelle demande</h2>
                  <p className="text-sm text-white/90">
                    Prenez-la en charge pour consulter des réparateurs. Le client verra que sa demande est à l’étude.
                  </p>
                </div>
              </div>
              {priseEnCharge.isError && <Alerte>{messageErreur(priseEnCharge.error)}</Alerte>}
              <Bouton
                variante="clair"
                className="w-full sm:w-auto"
                onClick={() => priseEnCharge.mutate()}
                disabled={priseEnCharge.isPending}
              >
                Prendre en charge
              </Bouton>
            </Carte>
          )}

          {demande.statut === 'DEVIS_REFUSE' && (
            <Carte className="space-y-4 bg-attention/18 text-attention-fonce shadow-none">
              <div className="flex items-start gap-3.5">
                <TuileIcone icone={ArrowCounterClockwise} teinte="rose" taille="md" />
                <p className="text-sm">
                  Le client a refusé le devis. Relancez l’étude pour consulter d’autres réparateurs ou proposer un autre
                  prix.
                </p>
              </div>
              {relance.isError && <Alerte>{messageErreur(relance.error)}</Alerte>}
              <Bouton
                variante="contour"
                className="w-full sm:w-auto"
                onClick={() => relance.mutate()}
                disabled={relance.isPending}
              >
                Reprendre l’étude
              </Bouton>
            </Carte>
          )}

          <Rubrique titre="La panne, dite par le client">
            <Carte className="space-y-5">
              <div className="flex items-start gap-3.5">
                <TuileMetier metier={demande.categorie} />
                <p className="min-w-0 flex-1 whitespace-pre-wrap pt-0.5 text-[15px] leading-relaxed">
                  {demande.description}
                </p>
              </div>
              {pieces.length > 0 && (
                <div className="space-y-3 border-t pt-4">
                  <h3 className="text-sm font-semibold">Photos et notes vocales</h3>
                  {photos.length > 0 && (
                    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
                      {photos.map((piece) => (
                        <li key={piece.id}>
                          <VignettePiece piece={piece} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {vocaux.map((piece) => (
                    <VignettePiece key={piece.id} piece={piece} />
                  ))}
                </div>
              )}
            </Carte>
          </Rubrique>

          <PrestatairesInteresses
            demandeId={demandeId}
            communeDemande={demande.commune}
            distances={distances}
            surConsulter={
              consultationOuverte
                ? (id) => {
                    setInteresse(id)
                    setConsultation(true)
                  }
                : undefined
            }
            aide={
              demande.statut === 'NOUVELLE'
                ? 'Prenez la demande en charge pour pouvoir les consulter.'
                : consultationOuverte
                  ? 'Ils ont vu ce besoin (sans les coordonnées du client) et se sont signalés.'
                  : undefined
            }
          />

          {demande.statut !== 'NOUVELLE' && (
            <Rubrique
              titre="Réparateurs consultés"
              action={
                consultationOuverte &&
                !consultation && (
                  <Bouton
                    taille="petite"
                    variante="doux"
                    onClick={() => {
                      setInteresse(undefined)
                      setConsultation(true)
                    }}
                  >
                    Consulter un réparateur
                  </Bouton>
                )
              }
            >
              <div className="space-y-3">
                {consultationOuverte && consultation && (
                  <ConsulterReparateur
                    key={interesse ?? 'libre'}
                    demande={demande}
                    reparateurInitial={interesse}
                    distances={distances}
                    interesses={new Set(interets.map((i) => i.reparateur_id))}
                    dejaConsultes={new Set(offres.filter((o) => o.statut !== 'refusee').map((o) => o.reparateur_id))}
                    surFin={() => {
                      setConsultation(false)
                      setInteresse(undefined)
                    }}
                  />
                )}
                <ListeOffres
                  demandeId={demandeId}
                  offres={offres}
                  offreChoisie={offre?.id}
                  surChoix={enEtude ? setOffreChoisie : undefined}
                  consultationOuverte={consultationOuverte}
                  distances={distances}
                />
              </div>
            </Rubrique>
          )}

          {offre && (
            <PreparerDevis
              key={offre.id}
              demandeId={demandeId}
              offre={offre}
              role={role}
              surFin={() => setOffreChoisie(undefined)}
            />
          )}

          {devis.length > 0 && (
            <Rubrique titre="Devis">
              <HistoriqueDevis demandeId={demandeId} devis={devis} />
            </Rubrique>
          )}

          {demande.statut === 'AFFECTEE' && <SuiviEnDirect demandeId={demandeId} nom={null} defaut="Le réparateur" />}
          <SectionAffectation demande={demande} offres={offres} devis={devis} role={role} />

          <SectionPaiements demandeId={demandeId} statut={demande.statut} devis={devis} role={role} />

          <FilMessages
            demandeId={demandeId}
            envois={messagesEnAttente}
            titre="Échanges avec le client"
            invitation="Aucun message. Posez ici vos questions au client."
          />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6">
          <LieuDemande
            point={point}
            commune={demande.commune}
            repere={demande.adresse}
            prestataires={prestatairesCarte}
          />

          {demande.contact_telephone && (
            <a
              href={`tel:${demande.contact_telephone}`}
              className={cn(variantesBouton({ variante: 'principal' }), 'w-full')}
            >
              <Phone className="size-4" weight="fill" aria-hidden /> Appeler le contact
            </a>
          )}

          <ListeCarte>
            <LigneInfo icone={Buildings} teinte="indigo" libelle="Client">
              {demande.entreprise_nom}
            </LigneInfo>
            {(demande.contact_nom || demande.contact_telephone) && (
              <LigneInfo icone={User} teinte="vert" libelle="Contact sur place">
                {demande.contact_nom}
                {demande.contact_telephone && (
                  <span className="block font-medium text-muted-foreground tabular-nums">
                    {formaterTelephone(demande.contact_telephone)}
                  </span>
                )}
              </LigneInfo>
            )}
            <LigneInfo icone={CalendarDots} teinte="rouge" libelle="Reçue le">
              {formaterDateHeure(demande.cree_le)}
            </LigneInfo>
            <LigneInfo icone={Hash} teinte="gris" libelle="Référence">
              {demande.reference}
            </LigneInfo>
          </ListeCarte>
        </aside>
      </div>
    </article>
  )
}
