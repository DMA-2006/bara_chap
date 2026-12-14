import { Camera, EnvelopeSimple, type Icon, Phone, SealCheck, UserCheck } from '@phosphor-icons/react'

import { type Badge, BADGES, badgesConnus } from '@/api/annuaire'
import { cn } from '@/lib/utils'

const ICONES: Readonly<Record<Badge, Icon>> = {
  valide: SealCheck,
  email_confirme: EnvelopeSimple,
  telephone: Phone,
  photo: Camera,
  reference: UserCheck,
}

/** Les badges de confiance d'un prestataire, en pastilles (ou en icônes seules si `compact`). */
export function BadgesConfiance({
  badges,
  compact,
  className,
}: {
  badges: readonly string[]
  compact?: boolean
  className?: string
}) {
  const connus = badgesConnus(badges)
  if (connus.length === 0) return null
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="Badges de confiance">
      {connus.map((badge) => {
        const Icone = ICONES[badge]
        const fort = badge === 'valide'
        return (
          <li
            key={badge}
            title={BADGES[badge]}
            className={cn(
              'inline-flex items-center gap-1 rounded-full text-xs font-medium',
              compact ? 'size-7 justify-center' : 'h-7 px-2.5',
              fort ? 'bg-muted text-foreground' : 'bg-muted text-muted-foreground',
            )}
          >
            <Icone
              className={cn('size-3.5 shrink-0', fort && 'text-succes')}
              weight={fort ? 'fill' : 'bold'}
              aria-hidden
            />
            <span className={cn(compact && 'sr-only')}>{BADGES[badge]}</span>
          </li>
        )
      })}
    </ul>
  )
}
