/** Une vignette du carrousel « Pros près de vous » : photo, distance, nom, service. */
import { Link } from '@tanstack/react-router'

import type { PrestataireResume } from '@/api/annuaire'
import { METIERS } from '@/api/demandes'
import { styleMetier } from '@/composants/icones-metiers'
import { TuileMetier } from '@/composants/TuileMetier'
import { cn } from '@/lib/utils'

import { PhotoPrestataire } from './PhotoPrestataire'
import { distancePrestataire, metierAffiche } from './presentation'

export function CarteProche({ prestataire: p }: { prestataire: PrestataireResume }) {
  const service = metierAffiche(p.metiers)
  return (
    <li className="w-40 shrink-0 snap-start">
      <Link
        to="/client/prestataires/$prestataireId"
        params={{ prestataireId: p.id }}
        className="block overflow-hidden rounded-2xl bg-card shadow-carte transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn('relative flex h-28 items-center justify-center', styleMetier(service).doux)}>
          <PhotoPrestataire prestataire={p} className="size-20 text-2xl ring-4" />
          {p.disponible && (
            <span className="absolute top-3 right-3 size-3 rounded-full bg-succes ring-[3px] ring-white">
              <span className="sr-only">Disponible</span>
            </span>
          )}
          <TuileMetier metier={service} taille="xs" className="absolute top-2.5 left-2.5" />
        </span>
        <span className="block space-y-0.5 p-3">
          <span className="block text-[15px] font-bold text-primary">{distancePrestataire(p)}</span>
          <span className="block truncate text-[15px] font-bold tracking-tight">{p.nom}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{METIERS[service]}</span>
        </span>
      </Link>
    </li>
  )
}
