/**
 * Une carte de l'annuaire : photo, nom, service en tuile colorée, distance, disponibilité,
 * confiance, et deux boutons ronds Appeler / WhatsApp. Toute la carte ouvre le profil ; les
 * boutons restent au-dessus du lien. `balise="div"` pour une carte seule, hors d'une liste.
 */
import { MapPin, SealCheck } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'

import type { PrestataireResume } from '@/api/annuaire'
import { type Metier, METIERS } from '@/api/demandes'
import { TuileMetier } from '@/composants/TuileMetier'
import { Pastille } from '@/composants/ui/pastille'
import { cn } from '@/lib/utils'

import { BadgesConfiance } from './BadgesConfiance'
import { BoutonsContact } from './BoutonsContact'
import { PhotoPrestataire } from './PhotoPrestataire'
import { distancePrestataire, metierAffiche, villes } from './presentation'

export function CartePrestataire({
  prestataire: p,
  metier,
  actif = false,
  surSurvol,
  balise: Balise = 'li',
}: {
  prestataire: PrestataireResume
  /** Le service cherché : c'est lui qu'on montre si le pro en fait plusieurs. */
  metier?: Metier | undefined
  actif?: boolean
  surSurvol?: (id: string | null) => void
  balise?: 'li' | 'div'
}) {
  const service = metierAffiche(p.metiers, metier)
  const distance = distancePrestataire(p)
  const autres = p.metiers.length - 1
  return (
    <Balise
      onMouseEnter={() => surSurvol?.(p.id)}
      onMouseLeave={() => surSurvol?.(null)}
      className={cn(
        'relative flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-carte transition-all duration-200 hover:shadow-flottant active:scale-[0.99]',
        actif && 'ring-2 ring-primary',
      )}
    >
      <div className="flex gap-3.5">
        <span className="relative shrink-0 self-start">
          <PhotoPrestataire prestataire={p} className="size-[68px] rounded-[20px] text-xl" />
          <TuileMetier metier={service} taille="xs" className="absolute -right-1.5 -bottom-1.5 ring-[3px] ring-card" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1">
            <Link
              to="/client/prestataires/$prestataireId"
              params={{ prestataireId: p.id }}
              className="truncate text-[17px] font-bold tracking-tight after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {p.nom}
            </Link>
            {p.badges.includes('valide') && (
              <SealCheck className="size-[18px] shrink-0 text-succes" weight="fill" aria-label="Validé par BARA’CHAP" />
            )}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {METIERS[service]}
            {autres > 0 && ` +${autres}`}
          </p>
          <p className="mt-1.5 flex min-w-0 items-center gap-1 text-sm">
            <MapPin className="size-4 shrink-0 text-primary" weight="fill" aria-hidden />
            {distance && <strong className="shrink-0 font-bold">{distance}</strong>}
            <span className="truncate text-muted-foreground">
              {distance && '· '}
              {villes(p.communes, 1)}
            </span>
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Pastille ton={p.disponible ? 'succes' : 'neutre'}>{p.disponible ? 'Disponible' : 'Occupé'}</Pastille>
          <BadgesConfiance badges={p.badges.filter((b) => b === 'reference' || b === 'email_confirme')} compact />
        </span>
        <BoutonsContact nom={p.nom} telephone={p.telephone} className="relative z-10" />
      </div>
    </Balise>
  )
}
