import { Camera, EnvelopeSimple, type Icon, Phone, SealCheck, UserCheck } from '@phosphor-icons/react'

import { type Badge, BADGES, badgesConnus } from '@/api/annuaire'
import { cn } from '@/lib/utils'

import './annuaire.css'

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

/**
 * La note de confiance : un petit anneau qui se remplit avec les vérifications du pro (validé,
 * téléphone, e-mail, photo, référence), et « 4/5 » à côté. `grand` : la version du profil.
 */
export function AnneauConfiance({
  badges,
  grand = false,
  className,
}: {
  badges: readonly string[]
  grand?: boolean
  className?: string
}) {
  const connus = badgesConnus(badges)
  const total = Object.keys(BADGES).length
  const part = connus.length / total
  const couleur = part >= 0.8 ? 'text-succes' : part >= 0.4 ? 'text-attention' : 'text-muted-foreground'
  const rayon = 15.9155
  return (
    <span
      role="img"
      aria-label={`Confiance : ${connus.length} vérification${connus.length > 1 ? 's' : ''} sur ${total}`}
      title={connus.map((b) => BADGES[b]).join(' · ') || 'Aucune vérification'}
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 font-bold tabular-nums',
        grand ? 'text-base' : 'text-[13px]',
        className,
      )}
    >
      <svg viewBox="0 0 36 36" className={cn('-rotate-90', grand ? 'size-9' : 'size-[22px]', couleur)} aria-hidden>
        <circle cx="18" cy="18" r={rayon} fill="none" stroke="currentColor" strokeOpacity={0.18} strokeWidth={5} />
        <circle
          cx="18"
          cy="18"
          r={rayon}
          fill="none"
          stroke="currentColor"
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`${part * 100} 100`}
          className="anneau-confiance"
        />
      </svg>
      <span>
        {connus.length}
        <span className="text-muted-foreground">/{total}</span>
      </span>
    </span>
  )
}
