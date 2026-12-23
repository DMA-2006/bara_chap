/**
 * Une vignette du carrousel « Pros près de vous », façon carte de visite : un bandeau de la
 * couleur du service, la photo qui le chevauche, le nom, le service, la distance.
 */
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
  const distance = distancePrestataire(p)
  return (
    <li className="w-[164px] shrink-0 snap-start">
      <Link
        to="/client/prestataires/$prestataireId"
        params={{ prestataireId: p.id }}
        className="block h-full overflow-hidden rounded-[22px] bg-card shadow-carte transition-[transform,box-shadow] duration-200 hover:shadow-flottant active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className={cn('relative block h-14', styleMetier(service).doux)}>
          <TuileMetier metier={service} taille="xs" className="absolute top-2.5 left-2.5" />
        </span>
        <span className="flex flex-col items-center px-3 pb-4 text-center">
          <span className="relative -mt-9">
            <PhotoPrestataire prestataire={p} className="size-[72px] text-xl shadow-carte ring-4 ring-card" />
            {p.disponible && (
              <span className="absolute right-0.5 bottom-0.5 size-4 rounded-full bg-succes ring-[3px] ring-card">
                <span className="sr-only">Disponible</span>
              </span>
            )}
          </span>
          <span className="mt-2 block w-full truncate text-[15px] font-bold tracking-tight">{p.nom}</span>
          <span className="block w-full truncate text-[13px] text-muted-foreground">{METIERS[service]}</span>
          {distance && (
            <span className="mt-2.5 inline-flex h-6 items-center rounded-full bg-primary-doux px-2.5 text-[12px] font-bold text-primary-fonce">
              {distance}
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}
