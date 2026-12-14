import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight, ClipboardList, Clock, Plus } from 'lucide-react'

import { type Demande, METIERS, requeteDemandes } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { ICONES_METIERS } from '@/composants/icones-metiers'
import { Bouton } from '@/composants/ui/bouton'
import { abandonnerEnvoi, type Envoi } from '@/lib/file-envoi'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES } from '@/lib/validation'

import { BadgeStatut } from './BadgeStatut'

/** Une demande gardée sur le téléphone, pas encore reçue par BARA'CHAP. */
function DemandeEnAttente({ envoi, fichiers }: { envoi: Envoi; fichiers: number }) {
  const refusee = envoi.etat === 'refuse'
  return (
    <li className="space-y-2 rounded-lg border bg-background border-dashed p-4">
      <div className="flex items-center gap-2">
        <Clock className="size-4 text-muted-foreground" aria-hidden />
        <span className="flex-1 font-medium">{envoi.libelle}</span>
        <span className="text-xs text-muted-foreground">{refusee ? 'Refusée' : 'En attente d’envoi'}</span>
      </div>
      {fichiers > 0 && (
        <p className="text-sm text-muted-foreground">
          {fichiers} fichier{fichiers > 1 ? 's' : ''} joint{fichiers > 1 ? 's' : ''}
        </p>
      )}
      {refusee ? (
        <>
          <Alerte>{envoi.erreur?.message}</Alerte>
          <Bouton variante="contour" taille="petite" onClick={() => void abandonnerEnvoi(envoi.cle_envoi)}>
            Retirer
          </Bouton>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Elle partira automatiquement dès que le réseau le permet.</p>
      )}
    </li>
  )
}

function CarteDemande({ demande }: { demande: Demande }) {
  // Seul « devis envoyé » peut cacher un accord : on ne lit les devis que pour celles-là.
  const { data: devis = [] } = useQuery({
    ...requeteDevisClient(demande.id),
    enabled: demande.statut === 'DEVIS_ENVOYE',
  })
  return (
    <li>
      <Link
        to="/client/demandes/$demandeId"
        params={{ demandeId: demande.id }}
        className="flex items-center gap-3 rounded-3xl border bg-card p-4 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{METIERS[demande.categorie]}</span>
            <BadgeStatut statut={statutAffiche(demande.statut, devis)} />
          </div>
          <p className="line-clamp-2 text-sm text-muted-foreground">{demande.description}</p>
          <p className="text-xs text-muted-foreground">
            {demande.reference} · {COMMUNES[demande.commune]} · {formaterDateHeure(demande.cree_le)}
          </p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      </Link>
    </li>
  )
}

export function ListeDemandes() {
  const { data: demandes, isPending, isError, error, refetch } = useQuery(requeteDemandes)
  const envois = useEnvois()
  const enAttente = envois.filter((envoi) => envoi.nature === 'demande')

  return (
    <section className="space-y-6">
      <div className="space-y-4 rounded-3xl border bg-background p-5">
        <div>
          <h1 className="text-xl font-semibold">Une panne ?</h1>
          <p className="text-sm text-muted-foreground">Choisissez le métier : photos ou note vocale, et c’est parti.</p>
        </div>
        <ul className="grid grid-cols-4 gap-1 sm:flex sm:gap-8">
          {ICONES_METIERS.map(({ metier, icone: Icone, couleur }) => (
            <li key={metier}>
              <Link
                to="/client/demandes/nouvelle"
                search={{ categorie: metier }}
                className="group flex flex-col items-center gap-2 text-center"
              >
                <span className="flex size-16 items-center justify-center rounded-full bg-muted transition group-hover:scale-105 group-hover:bg-primary/10">
                  <Icone className={cn('size-7', couleur)} aria-hidden />
                </span>
                <span className="text-xs font-medium sm:text-sm">{METIERS[metier]}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/client/demandes/nouvelle" className="group flex flex-col items-center gap-2 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground transition group-hover:scale-105">
                <Plus className="size-7" aria-hidden />
              </span>
              <span className="text-xs font-medium sm:text-sm">Nouvelle demande</span>
            </Link>
          </li>
        </ul>
      </div>

      <h2 className="text-lg font-semibold">Mes demandes</h2>

      {enAttente.length > 0 && (
        <ul className="space-y-3">
          {enAttente.map((envoi) => (
            <DemandeEnAttente
              key={envoi.cle_envoi}
              envoi={envoi}
              fichiers={envois.filter((e) => e.parent === envoi.cle_envoi && e.nature === 'piece').length}
            />
          ))}
        </ul>
      )}

      {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {isError && !demandes && (
        <div className="space-y-3">
          <Alerte>{messageErreur(error)}</Alerte>
          <Bouton variante="contour" onClick={() => void refetch()}>
            Réessayer
          </Bouton>
        </div>
      )}

      {demandes && demandes.length === 0 && enAttente.length === 0 && (
        <div className="space-y-2 rounded-3xl border border-dashed bg-background p-8 text-center">
          <ClipboardList className="mx-auto size-10 text-muted-foreground/60" aria-hidden />
          <p className="font-medium">Aucune demande pour l’instant</p>
          <p className="text-sm text-muted-foreground">
            Vos demandes s’afficheront ici, avec leur avancement : devis, réparateur, travaux.
          </p>
        </div>
      )}

      {demandes && demandes.length > 0 && (
        <ul className="space-y-3">
          {demandes.map((demande) => (
            <CarteDemande key={demande.id} demande={demande} />
          ))}
        </ul>
      )}
    </section>
  )
}
