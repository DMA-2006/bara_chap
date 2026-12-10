import { STATUTS_REPARATEUR, type StatutReparateur } from '@/api/reseau-reparateurs'
import { cn } from '@/lib/utils'

export function BadgeReparateur({ statut }: { statut: StatutReparateur }) {
  const { libelle, classes } = STATUTS_REPARATEUR[statut]
  return (
    <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium', classes)}>{libelle}</span>
  )
}
