/**
 * Une carte de l'annuaire, du plus important au détail : photo et service, nom, distance en
 * pastille ; disponibilité et note de confiance ; puis, sous un trait fin, l'expérience et les
 * deux boutons ronds Appeler / WhatsApp. Toute la carte ouvre le profil ; les boutons restent
 * au-dessus du lien. `balise="div"` pour une carte seule, hors d'une liste.
 */
import { NavigationArrow, SealCheck } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'

import type { PrestataireResume } from '@/api/annuaire'
import { type Metier, METIERS } from '@/api/demandes'
import { TuileMetier } from '@/composants/TuileMetier'
import { Pastille } from '@/composants/ui/pastille'
import { cn } from '@/lib/utils'

import { AnneauConfiance } from './BadgesConfiance'
import { BoutonsContact } from './BoutonsContact'
import { PhotoPrestataire } from './PhotoPrestataire'
import { distancePrestataire, metierAffiche, missions, villes } from './presentation'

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
        'relative rounded-[22px] bg-card p-4 shadow-carte transition-[box-shadow,transform] duration-200 hover:shadow-flottant active:scale-[0.99]',
        actif && 'ring-2 ring-primary',
      )}
    >
      <div className="flex gap-3.5">
        <span className="relative shrink-0 self-start">
          <PhotoPrestataire prestataire={p} className="size-16 rounded-[20px] text-lg ring-0" />
          <TuileMetier metier={service} taille="xs" className="absolute -right-1.5 -bottom-1.5 ring-[3px] ring-card" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1 pt-0.5">
              <Link
                to="/client/prestataires/$prestataireId"
                params={{ prestataireId: p.id }}
                className="truncate text-[17px] leading-tight font-bold tracking-tight after:absolute after:inset-0 after:rounded-[22px] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {p.nom}
              </Link>
              {p.badges.includes('valide') && (
                <SealCheck
                  className="size-[18px] shrink-0 text-succes"
                  weight="fill"
                  aria-label="Validé par BARA’CHAP"
                />
              )}
            </p>
            {distance && (
              <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-primary-doux px-2.5 text-[13px] font-bold whitespace-nowrap text-primary-fonce">
                <NavigationArrow className="size-3.5 rotate-90" weight="fill" aria-hidden />
                {distance}
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {METIERS[service]}
            {autres > 0 && ` +${autres}`}
            {p.communes.length > 0 && ` · ${villes(p.communes, 1)}`}
          </p>
          <p className="mt-2 flex items-center gap-2">
            <Pastille ton={p.disponible ? 'succes' : 'neutre'}>{p.disponible ? 'Disponible' : 'Occupé'}</Pastille>
            <AnneauConfiance badges={p.badges} />
          </p>
        </div>
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-border/60 pt-3">
        <span className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">
          {missions(p.nb_missions_terminees)}
        </span>
        <BoutonsContact nom={p.nom} telephone={p.telephone} className="relative z-10" />
      </div>
    </Balise>
  )
}
