import { type Urgence, URGENCES } from '@/api/demandes'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'

const TONS: Readonly<Record<Urgence, TonPastille>> = {
  normale: 'neutre',
  urgente: 'attention',
  critique: 'erreur',
}

/** L'urgence d'une panne, en pastille douce (v5) ; rien quand elle est normale, sauf si `toujours`. */
export function PastilleUrgence({
  urgence,
  toujours = false,
  className,
}: {
  urgence: Urgence
  toujours?: boolean
  className?: string
}) {
  if (urgence === 'normale' && !toujours) return null
  return (
    <Pastille ton={TONS[urgence]} className={className}>
      {URGENCES[urgence].libelle}
    </Pastille>
  )
}
