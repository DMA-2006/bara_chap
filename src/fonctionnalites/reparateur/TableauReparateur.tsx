/** Accueil du réparateur validé : ce qu'il a à faire aujourd'hui, le plus pressé d'abord. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MessageSquare, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'

import { METIERS, URGENCES } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  CLE_REPARATEUR,
  ETATS_MISSION,
  missionActive,
  realiserVisite,
  requeteFils,
  requeteMissions,
  requeteOffresRecues,
  requeteVisites,
  STATUTS_OFFRE_RECUE,
  STATUTS_VISITE,
  type Visite,
} from '@/api/reparateur'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { formaterCreneau, formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

const classesLigne = 'flex items-center gap-3 p-4 hover:bg-muted/50'

function Section({ titre, vide, children }: { titre: string; vide?: string | false; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{titre}</h2>
      {vide ? <p className="text-sm text-muted-foreground">{vide}</p> : children}
    </section>
  )
}

function Urgence({ urgence }: { urgence: keyof typeof URGENCES }) {
  if (urgence === 'normale') return null
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-full px-2 py-0.5 text-xs',
        urgence === 'critique' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900',
      )}
    >
      {URGENCES[urgence].libelle}
    </span>
  )
}

function LigneVisite({ visite }: { visite: Visite }) {
  const clientRequetes = useQueryClient()
  const realisation = useMutation({
    mutationFn: () => realiserVisite(visite.id),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR }),
  })
  return (
    <li className="space-y-2 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {METIERS[visite.categorie]} · {COMMUNES[visite.commune]}
        </span>
        <span className="text-muted-foreground">{STATUTS_VISITE[visite.statut]}</span>
      </div>
      {visite.creneau_debut && visite.creneau_fin && <p>{formaterCreneau(visite.creneau_debut, visite.creneau_fin)}</p>}
      {visite.lieu && (
        <p className="text-muted-foreground">
          {visite.lieu.entreprise_nom}
          {visite.lieu.adresse && ` · ${visite.lieu.adresse}`}
          {visite.lieu.contact_telephone && (
            <>
              {' · '}
              <a className="text-primary underline" href={`tel:${visite.lieu.contact_telephone}`}>
                {formaterTelephone(visite.lieu.contact_telephone)}
              </a>
            </>
          )}
          {visite.lieu.lien_carte && (
            <>
              {' · '}
              <a className="text-primary underline" href={visite.lieu.lien_carte} target="_blank" rel="noreferrer">
                Itinéraire
              </a>
            </>
          )}
        </p>
      )}
      {visite.statut === 'planifie' && (
        <Bouton taille="petite" onClick={() => realisation.mutate()} disabled={realisation.isPending}>
          Visite faite
        </Bouton>
      )}
      {realisation.isError && <Alerte>{messageErreur(realisation.error)}</Alerte>}
    </li>
  )
}

export function TableauReparateur({ nom }: { nom: string }) {
  const offres = useQuery(requeteOffresRecues)
  const missions = useQuery(requeteMissions)
  const visites = useQuery(requeteVisites)
  const fils = useQuery(requeteFils)

  const aChiffrer = (offres.data ?? []).filter((o) => o.peut_repondre)
  const enCours = (missions.data ?? []).filter(missionActive)
  const visitesAFaire = (visites.data ?? []).filter((v) => v.statut === 'planifie' || v.statut === 'accepte')
  const passees = (missions.data ?? []).filter((m) => !missionActive(m))
  const erreur = offres.error ?? missions.error ?? visites.error

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Bonjour {nom.split(' ')[0]}</h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/reparateur/messages" className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm">
            <MessageSquare className="size-4" aria-hidden />
            Messages{fils.data && fils.data.length > 0 && ` (${fils.data.length})`}
          </Link>
          <Link to="/reparateur/inscription" className="inline-flex h-9 items-center rounded-md border px-3 text-sm">
            Mon dossier
          </Link>
          <Link
            to="/reparateur/paiements"
            className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm"
          >
            <Wallet className="size-4" aria-hidden />
            Paiements
          </Link>
        </div>
      </header>
      {erreur && !offres.data && !missions.data && <Alerte>{messageErreur(erreur)}</Alerte>}

      <Section titre="Mes missions" vide={missions.data && enCours.length === 0 && 'Aucune mission en cours.'}>
        <ul className="divide-y rounded-lg border bg-background">
          {enCours.map((mission) => (
            <li key={mission.id}>
              <Link to="/reparateur/missions/$missionId" params={{ missionId: mission.id }} className={classesLigne}>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {METIERS[mission.categorie]} · {COMMUNES[mission.commune]}
                    </span>
                    <Urgence urgence={mission.urgence} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {ETATS_MISSION[mission.etat]} · {formaterCreneau(mission.creneau_debut, mission.creneau_fin)}
                  </p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        titre="Prix demandés"
        vide={offres.data && aChiffrer.length === 0 && 'Aucune demande de prix en attente.'}
      >
        <ul className="divide-y rounded-lg border bg-background">
          {aChiffrer.map((offre) => (
            <li key={offre.id}>
              <Link to="/reparateur/consultations/$offreId" params={{ offreId: offre.id }} className={classesLigne}>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {METIERS[offre.categorie]} · {COMMUNES[offre.commune]}
                    </span>
                    <Urgence urgence={offre.urgence} />
                  </div>
                  <p className="truncate text-sm text-muted-foreground">{offre.description}</p>
                  <p className="text-xs text-muted-foreground">
                    {STATUTS_OFFRE_RECUE[offre.statut]} · demandé le {formaterDateHeure(offre.sollicitee_le)}
                  </p>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {visitesAFaire.length > 0 && (
        <Section titre="Visites de diagnostic">
          <ul className="divide-y rounded-lg border bg-background">
            {visitesAFaire.map((visite) => (
              <LigneVisite key={visite.id} visite={visite} />
            ))}
          </ul>
        </Section>
      )}

      {passees.length > 0 && (
        <Section titre="Missions passées">
          <ul className="divide-y rounded-lg border bg-background">
            {passees.map((mission) => (
              <li key={mission.id}>
                <Link to="/reparateur/missions/$missionId" params={{ missionId: mission.id }} className={classesLigne}>
                  <span className="flex-1 text-sm">
                    {mission.reference} · {METIERS[mission.categorie]} · {COMMUNES[mission.commune]}
                  </span>
                  <span className="text-xs text-muted-foreground">{ETATS_MISSION[mission.etat]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
