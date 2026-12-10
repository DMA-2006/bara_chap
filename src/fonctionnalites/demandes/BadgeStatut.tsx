import { STATUTS, type Statut, type Ton } from '@/api/demandes'
import { cn } from '@/lib/utils'

const COULEURS: Readonly<Record<Ton, string>> = {
  neutre: 'bg-muted text-foreground',
  action: 'bg-amber-100 text-amber-900',
  succes: 'bg-emerald-100 text-emerald-900',
  alerte: 'bg-red-100 text-red-900',
  fin: 'bg-zinc-100 text-zinc-500',
}

export function BadgeStatut({ statut, className }: { statut: Statut; className?: string }) {
  const { libelle, ton } = STATUTS[statut]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        COULEURS[ton],
        className,
      )}
    >
      {libelle}
    </span>
  )
}
