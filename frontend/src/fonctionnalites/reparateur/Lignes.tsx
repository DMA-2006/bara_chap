/** Lignes et cartes de l'espace prestataire : prochaine mission, missions, visites, historique. */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownLeft,
  CalendarDots,
  CaretRight,
  CheckCircle,
  Hourglass,
  type Icon,
  MinusCircle,
  NavigationArrow,
  Tag,
} from '@phosphor-icons/react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { CLE_REPARATEUR, type Mission, realiserVisite, STATUTS_VISITE, type Visite } from '@/api/reparateur'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import type { Teinte } from '@/composants/teintes'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { LigneListe } from '@/composants/ui/liste-groupee'
import { Pastille } from '@/composants/ui/pastille'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { formaterCreneau, formaterFcfa, formaterTelephone } from '@/lib/formats'
import { cn } from '@/lib/utils'

import type { GenreActivite, LigneActivite } from './activite'
import { BoutonAppeler, PastilleEtat } from './elements'
import { libelleDistance } from './filtres-opportunites'

const classesLigne =
  'flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none sm:px-5'

const heure = new Intl.DateTimeFormat('fr-CI', { timeStyle: 'short', timeZone: 'Africa/Abidjan' })
const jourCourt = new Intl.DateTimeFormat('fr-CI', { day: 'numeric', month: 'short', timeZone: 'Africa/Abidjan' })

/**
 * La prochaine mission, en grand : service, créneau, distance, et « Y aller », qui ouvre
 * l'itinéraire intégré de la mission (jamais une application de cartes externe).
 */
export function ProchaineMission({
  mission,
  titre,
  distanceKm,
}: {
  mission: Mission
  /** « Aujourd'hui », « Prochaine mission »… (voir `titreProchaine`). */
  titre: string
  distanceKm?: number | null | undefined
}) {
  const distance = libelleDistance(distanceKm)
  return (
    <section className="space-y-4 rounded-2xl bg-card p-5 shadow-carte sm:p-6">
      <div className="flex items-start gap-3.5">
        <TuileMetier metier={mission.categorie} taille="lg" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs font-bold tracking-wide text-primary-fonce uppercase">{titre}</p>
          <h2 className="text-lg leading-tight font-bold tracking-tight">
            {METIERS[mission.categorie]} · {libelleCommune(mission.commune)}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {distance && (
              <Pastille ton="info" icone={NavigationArrow}>
                {distance}
              </Pastille>
            )}
            <PastilleEtat etat={mission.etat} />
            <PastilleUrgence urgence={mission.urgence} />
          </div>
        </div>
      </div>
      <p className="flex items-center gap-2.5 text-[15px]">
        <CalendarDots className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="font-semibold">{formaterCreneau(mission.creneau_debut, mission.creneau_fin)}</span>
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <Link
          to="/reparateur/missions/$missionId"
          params={{ missionId: mission.id }}
          hash="y-aller"
          className={cn(variantesBouton({ taille: 'grande' }), 'w-full')}
        >
          <NavigationArrow className="size-5" weight="fill" aria-hidden /> Y aller
        </Link>
        <Link
          to="/reparateur/missions/$missionId"
          params={{ missionId: mission.id }}
          className={cn(variantesBouton({ taille: 'grande', variante: 'doux' }), 'w-full')}
        >
          Ouvrir
        </Link>
      </div>
    </section>
  )
}

/** Une mission dans une liste : service et commune, créneau, état, montant de main-d'œuvre. */
export function LigneMission({ mission }: { mission: Mission }) {
  const terminee = mission.etat === 'validee' || mission.etat === 'annulee'
  return (
    <li>
      <Link to="/reparateur/missions/$missionId" params={{ missionId: mission.id }} className={classesLigne}>
        <TuileMetier metier={mission.categorie} className={cn(terminee && 'opacity-70')} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate font-bold">
            {METIERS[mission.categorie]} · {libelleCommune(mission.commune)}
          </p>
          <p className="truncate text-[13px] text-muted-foreground">
            {terminee ? mission.reference : formaterCreneau(mission.creneau_debut, mission.creneau_fin)}
          </p>
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <PastilleEtat etat={mission.etat} />
            {!terminee && <PastilleUrgence urgence={mission.urgence} />}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-right text-sm font-bold tabular-nums">{formaterFcfa(mission.prix_main_oeuvre)}</span>
          <CaretRight className="size-4 text-muted-foreground/60" aria-hidden />
        </div>
      </Link>
    </li>
  )
}

export function LigneVisite({ visite }: { visite: Visite }) {
  const clientRequetes = useQueryClient()
  const realisation = useMutation({
    mutationFn: () => realiserVisite(visite.id),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR }),
  })
  return (
    <li className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex items-start gap-3.5">
        <TuileMetier metier={visite.categorie} />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-bold">
            Visite · {METIERS[visite.categorie]} · {libelleCommune(visite.commune)}
          </p>
          <Pastille ton={visite.statut === 'planifie' ? 'attention' : 'info'}>{STATUTS_VISITE[visite.statut]}</Pastille>
          {visite.creneau_debut && visite.creneau_fin && (
            <p className="text-sm font-semibold">{formaterCreneau(visite.creneau_debut, visite.creneau_fin)}</p>
          )}
          {visite.lieu && (
            <p className="text-sm text-muted-foreground">
              {visite.lieu.entreprise_nom}
              {visite.lieu.adresse && ` · ${visite.lieu.adresse}`}
              {visite.lieu.contact_telephone && ` · ${formaterTelephone(visite.lieu.contact_telephone)}`}
            </p>
          )}
        </div>
      </div>
      {visite.lieu?.contact_telephone && (
        <BoutonAppeler telephone={visite.lieu.contact_telephone} className="w-fit pl-[3.875rem]" />
      )}
      {visite.statut === 'planifie' && (
        <Bouton className="w-full sm:w-auto" onClick={() => realisation.mutate()} disabled={realisation.isPending}>
          Visite faite
        </Bouton>
      )}
      {realisation.isError && <Alerte>{messageErreur(realisation.error)}</Alerte>}
    </li>
  )
}

const STYLES_ACTIVITE: Readonly<Record<GenreActivite, { icone: Icon; teinte: Teinte }>> = {
  paiement: { icone: ArrowDownLeft, teinte: 'vert' },
  mission_validee: { icone: CheckCircle, teinte: 'bleu' },
  mission_terminee: { icone: Hourglass, teinte: 'orange' },
  prix_demande: { icone: Tag, teinte: 'indigo' },
  retenue: { icone: MinusCircle, teinte: 'rouge' },
}

/** Une ligne d'historique, à la mode des listes iOS : tuile colorée, titre, détail et heure, montant. */
export function LigneHistorique({ ligne, avecJour = false }: { ligne: LigneActivite; avecJour?: boolean }) {
  const { icone, teinte } = STYLES_ACTIVITE[ligne.genre]
  const date = new Date(ligne.date)
  const montant = ligne.montant !== undefined && (
    <span
      className={cn(
        'text-sm font-bold',
        ligne.montant < 0 ? 'text-destructive' : ligne.genre === 'paiement' ? 'text-succes-fonce' : 'text-foreground',
      )}
    >
      {ligne.montant < 0 ? '−' : ligne.genre === 'paiement' ? '+' : ''}
      {formaterFcfa(Math.abs(ligne.montant))}
    </span>
  )
  const commun = {
    titre: ligne.titre,
    sousTitre: `${ligne.detail} · ${avecJour ? `${jourCourt.format(date)}, ` : ''}${heure.format(date)}`,
    icone,
    teinte,
    valeur: montant || undefined,
  }
  if (ligne.missionId) {
    return (
      <LigneListe
        {...commun}
        lien={{ to: '/reparateur/missions/$missionId', params: { missionId: ligne.missionId } }}
      />
    )
  }
  if (ligne.offreId) {
    return (
      <LigneListe {...commun} lien={{ to: '/reparateur/consultations/$offreId', params: { offreId: ligne.offreId } }} />
    )
  }
  return <LigneListe {...commun} />
}
