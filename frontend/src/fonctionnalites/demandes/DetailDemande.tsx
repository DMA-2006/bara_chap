/**
 * Le détail d'une demande (v5) : grand titre, frise d'étapes colorée, le besoin, le pro
 * affecté, le devis (code secret), les fichiers, le lieu sur la carte intégrée, les messages.
 * Sur ordinateur : deux colonnes (le suivi à gauche, le lieu et les actions à droite).
 */
import { useQuery } from '@tanstack/react-query'

import { METIERS, peutAnnuler, requeteDemande } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Chargement } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { Pastille } from '@/composants/ui/pastille'
import { formaterDateHeure } from '@/lib/formats'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES } from '@/lib/validation'

import { AnnulerDemande } from './AnnulerDemande'
import { BadgeStatut } from './BadgeStatut'
import { FilMessages } from './FilMessages'
import { SectionDevis } from './SectionDevis'
import { SectionFichiers } from './SectionFichiers'
import { SectionLieu } from './SectionLieu'
import { SectionTravaux } from './SectionTravaux'
import { SuiviDemande } from './SuiviDemande'

const RETOUR = { to: '/client/demandes', libelle: 'Mes demandes' } as const

export function DetailDemande({ demandeId, moi }: { demandeId: string; moi: MonCompte }) {
  const { data: demande, isPending, error } = useQuery(requeteDemande(demandeId))
  const { data: devis = [] } = useQuery(requeteDevisClient(demandeId))
  const envois = useEnvois().filter((envoi) => envoi.demande_id === demandeId)
  const envoisDe = (nature: string) => envois.filter((envoi) => envoi.nature === nature)

  if (isPending) {
    return (
      <div className="space-y-6">
        <GrandTitre retour={RETOUR} titre="Demande" />
        <Chargement lignes={3} />
      </div>
    )
  }
  if (!demande) {
    return (
      <div className="space-y-6">
        <GrandTitre retour={RETOUR} titre="Demande" />
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  }

  const affiche = statutAffiche(demande.statut, devis)
  return (
    <article className="space-y-6">
      <GrandTitre
        retour={RETOUR}
        etiquette={<BadgeStatut statut={affiche} />}
        titre={METIERS[demande.categorie]}
        sousTitre={`${demande.reference} · ${formaterDateHeure(demande.cree_le)}`}
      />

      <SuiviDemande statut={affiche} />

      {/*
        Au téléphone, une seule colonne dans l'ordre utile (le lieu avant les fichiers et les
        messages) : les deux colonnes s'effacent (`contents`) et `order` range les blocs.
      */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="contents lg:col-span-7 lg:block lg:space-y-6">
          <section aria-label="Le besoin" className="order-1 space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-5">
            <div className="flex items-start gap-3.5">
              <TuileMetier metier={demande.categorie} />
              <p className="min-w-0 flex-1 pt-0.5 text-[16px] leading-relaxed whitespace-pre-wrap">
                {demande.description}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border/80 pt-3">
              <PastilleUrgence urgence={demande.urgence} toujours />
              <Pastille ton="info">{COMMUNES[demande.commune].replace(/^Abidjan · /, '')}</Pastille>
            </div>
          </section>

          <div className="order-2 empty:hidden">
            <SectionTravaux demandeId={demandeId} statut={demande.statut} />
          </div>
          <div className="order-3 empty:hidden">
            <SectionDevis demandeId={demandeId} statut={demande.statut} />
          </div>
          <div className="order-5">
            <SectionFichiers demandeId={demandeId} statut={demande.statut} envois={envoisDe('piece')} />
          </div>
          <div className="order-6">
            <FilMessages demandeId={demandeId} envois={envoisDe('message')} />
          </div>
        </div>

        <aside className="contents lg:sticky lg:top-6 lg:col-span-5 lg:block lg:space-y-6">
          <div className="order-4">
            <SectionLieu demandeId={demandeId} statut={demande.statut} moi={moi} envois={envoisDe('lieu')} />
          </div>
          {peutAnnuler(demande.statut) && (
            <div className="order-7">
              <AnnulerDemande demandeId={demandeId} statut={demande.statut} />
            </div>
          )}
        </aside>
      </div>
    </article>
  )
}
