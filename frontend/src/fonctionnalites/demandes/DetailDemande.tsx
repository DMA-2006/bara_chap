import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { METIERS, peutAnnuler, requeteDemande, STATUTS, URGENCES } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { Alerte } from '@/composants/ui/alerte'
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

export function DetailDemande({ demandeId, moi }: { demandeId: string; moi: MonCompte }) {
  const { data: demande, isPending, error } = useQuery(requeteDemande(demandeId))
  const { data: devis = [] } = useQuery(requeteDevisClient(demandeId))
  const envois = useEnvois().filter((envoi) => envoi.demande_id === demandeId)
  const envoisDe = (nature: string) => envois.filter((envoi) => envoi.nature === nature)

  const retour = (
    <Link to="/client" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> Mes demandes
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

  const affiche = statutAffiche(demande.statut, devis)
  const statut = STATUTS[affiche]
  return (
    <article className="space-y-8">
      <header className="space-y-3">
        {retour}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold">{METIERS[demande.categorie]}</h1>
          <BadgeStatut statut={affiche} />
        </div>
        <p className="text-sm text-muted-foreground">
          {demande.reference} · envoyée le {formaterDateHeure(demande.cree_le)}
        </p>
        <Alerte ton="info">{statut.explication}</Alerte>
      </header>

      <SectionTravaux demandeId={demandeId} statut={demande.statut} />
      <SectionDevis demandeId={demandeId} statut={demande.statut} />

      <section className="space-y-2">
        <h2 className="font-semibold">La panne</h2>
        <p className="whitespace-pre-wrap text-sm">{demande.description}</p>
        <p className="text-sm text-muted-foreground">
          Urgence : {URGENCES[demande.urgence].libelle} · {COMMUNES[demande.commune]}
        </p>
      </section>

      <SectionFichiers demandeId={demandeId} statut={demande.statut} envois={envoisDe('piece')} />
      <SectionLieu demandeId={demandeId} statut={demande.statut} moi={moi} envois={envoisDe('lieu')} />
      <FilMessages demandeId={demandeId} envois={envoisDe('message')} />

      {peutAnnuler(demande.statut) && <AnnulerDemande demandeId={demandeId} statut={demande.statut} />}
    </article>
  )
}
