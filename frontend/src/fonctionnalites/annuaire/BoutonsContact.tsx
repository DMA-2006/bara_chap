/** Appeler et WhatsApp, en deux boutons ronds (44 px). Rien si le numéro n'est pas reconnu. */
import { Phone, WhatsappLogo } from '@phosphor-icons/react'

import { cn } from '@/lib/utils'

import { lienAppel, lienWhatsApp } from './contact'

const ROND =
  'flex size-11 items-center justify-center rounded-full transition-transform active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

export function BoutonsContact({ nom, telephone, className }: { nom: string; telephone: string; className?: string }) {
  const appel = lienAppel(telephone)
  const whatsapp = lienWhatsApp(telephone, `Bonjour ${nom}, je vous ai trouvé sur BARA’CHAP.`)
  if (!appel || !whatsapp) return null
  return (
    <span className={cn('flex shrink-0 gap-2', className)}>
      <a href={appel} aria-label={`Appeler ${nom}`} className={cn(ROND, 'bg-primary-doux text-primary-fonce')}>
        <Phone className="size-5" weight="fill" aria-hidden />
      </a>
      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Écrire à ${nom} sur WhatsApp`}
        className={cn(ROND, 'bg-succes/12 text-succes-fonce')}
      >
        <WhatsappLogo className="size-5" weight="fill" aria-hidden />
      </a>
    </span>
  )
}
