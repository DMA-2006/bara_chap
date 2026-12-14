/**
 * Un dossier vu par l'équipe : la panne, le client, les réparateurs consultés et les devis.
 *
 * Le parcours : prendre en charge → consulter un ou plusieurs réparateurs → choisir une
 * offre chiffrée → fixer le prix client (marge contrôlée par le serveur) → envoyer le devis.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, MapPin, Phone } from 'lucide-react'
import { useState } from 'react'

import { CLE_DEMANDES, METIERS, requetePieces, URGENCES } from '@/api/demandes'
import { prendreEnCharge, relancer, requeteDemandeInterne, requeteDevis, requeteOffres } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { BadgeStatut } from '@/fonctionnalites/demandes/BadgeStatut'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { lienCarte } from '@/lib/position'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES } from '@/lib/validation'

import { ConsulterReparateur } from './ConsulterReparateur'
import { HistoriqueDevis } from './HistoriqueDevis'
import { ListeOffres } from './ListeOffres'
import { PreparerDevis } from './PreparerDevis'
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

export function DossierEquipe({ demandeId, moi }: { demandeId: string; moi: MonCompte }) {
  const { data: demande, isPending, error } = useQuery(requeteDemandeInterne(demandeId))
  const enEtude = demande?.statut === 'EN_QUALIFICATION'
  const { data: offres = [] } = useQuery({ ...requeteOffres(demandeId), enabled: demande?.statut !== 'NOUVELLE' })
  const { data: devis = [] } = useQuery({ ...requeteDevis(demandeId), enabled: demande?.statut !== 'NOUVELLE' })
  const { data: pieces = [] } = useQuery(requetePieces(demandeId))
  const messagesEnAttente = useEnvois().filter((e) => e.demande_id === demandeId && e.nature === 'message')
  const [consultation, setConsultation] = useState(false)
  const [offreChoisie, setOffreChoisie] = useState<string>()
  const priseEnCharge = useActionDossier(demandeId, prendreEnCharge)
  const relance = useActionDossier(demandeId, relancer)

  const retour = (
    <Link to="/equipe" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> Demandes
    </Link>
  )
  if (isPending) return <p className="text-sm text-muted-foreground">Chargement…</p>
  if (!demande) {
    return (
      <div className="space-y-4">
        {retour}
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

  return (
    <article className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="space-y-6">
        <header className="space-y-3">
          {retour}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold">{demande.entreprise_nom}</h1>
            <BadgeStatut statut={demande.statut} />
          </div>
          <p className="text-sm text-muted-foreground">
            {demande.reference} · {METIERS[demande.categorie]} · {URGENCES[demande.urgence].libelle} · reçue le{' '}
            {formaterDateHeure(demande.cree_le)}
          </p>
        </header>

        <section className="space-y-2">
          <h2 className="font-semibold">La panne, dite par le client</h2>
          <p className="whitespace-pre-wrap text-sm">{demande.description}</p>
        </section>

        <section className="space-y-1 text-sm">
          <h2 className="font-semibold">Sur place</h2>
          <p className="flex items-center gap-2">
            <MapPin className="size-4 text-muted-foreground" aria-hidden />
            {COMMUNES[demande.commune]}
            {demande.adresse && ` · ${demande.adresse}`}
            {demande.latitude !== null && demande.longitude !== null && (
              <a
                className="text-primary underline"
                href={lienCarte(demande.latitude, demande.longitude)}
                target="_blank"
                rel="noreferrer"
              >
                carte
              </a>
            )}
          </p>
          {(demande.contact_nom || demande.contact_telephone) && (
            <p className="flex items-center gap-2">
              <Phone className="size-4 text-muted-foreground" aria-hidden />
              {demande.contact_nom}
              {demande.contact_telephone && (
                <a className="text-primary underline" href={`tel:${demande.contact_telephone}`}>
                  {formaterTelephone(demande.contact_telephone)}
                </a>
              )}
            </p>
          )}
        </section>

        {pieces.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-semibold">Photos et notes vocales</h2>
            {photos.length > 0 && (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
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
          </section>
        )}

        <FilMessages
          demandeId={demandeId}
          envois={messagesEnAttente}
          titre="Échanges avec le client"
          invitation="Aucun message. Posez ici vos questions au client."
        />
      </div>

      <div className="space-y-6">
        {demande.statut === 'NOUVELLE' && (
          <section className="space-y-3 rounded-lg border bg-background p-4">
            <h2 className="font-semibold">Nouvelle demande</h2>
            <p className="text-sm text-muted-foreground">
              Prenez-la en charge pour consulter des réparateurs. Le client verra que sa demande est à l’étude.
            </p>
            {priseEnCharge.isError && <Alerte>{messageErreur(priseEnCharge.error)}</Alerte>}
            <Bouton onClick={() => priseEnCharge.mutate()} disabled={priseEnCharge.isPending}>
              Prendre en charge
            </Bouton>
          </section>
        )}

        {demande.statut !== 'NOUVELLE' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Réparateurs consultés</h2>
              {consultationOuverte && !consultation && (
                <Bouton taille="petite" variante="contour" onClick={() => setConsultation(true)}>
                  Consulter un réparateur
                </Bouton>
              )}
            </div>
            {consultationOuverte && consultation && (
              <ConsulterReparateur
                demande={demande}
                dejaConsultes={new Set(offres.filter((o) => o.statut !== 'refusee').map((o) => o.reparateur_id))}
                surFin={() => setConsultation(false)}
              />
            )}
            <ListeOffres
              demandeId={demandeId}
              offres={offres}
              offreChoisie={offre?.id}
              surChoix={enEtude ? setOffreChoisie : undefined}
              consultationOuverte={consultationOuverte}
            />
          </section>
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

        <SectionAffectation demande={demande} offres={offres} devis={devis} role={role} />

        <SectionPaiements demandeId={demandeId} statut={demande.statut} devis={devis} role={role} />

        {devis.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-semibold">Devis</h2>
            <HistoriqueDevis demandeId={demandeId} devis={devis} />
          </section>
        )}

        {demande.statut === 'DEVIS_REFUSE' && (
          <section className="space-y-3 rounded-lg border bg-background p-4">
            <p className="text-sm text-muted-foreground">
              Le client a refusé le devis. Relancez l’étude pour consulter d’autres réparateurs ou proposer un autre
              prix.
            </p>
            {relance.isError && <Alerte>{messageErreur(relance.error)}</Alerte>}
            <Bouton variante="contour" onClick={() => relance.mutate()} disabled={relance.isPending}>
              Reprendre l’étude
            </Bouton>
          </section>
        )}
      </div>
    </article>
  )
}
