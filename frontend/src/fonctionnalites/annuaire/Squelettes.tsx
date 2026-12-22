/** Les squelettes de l'annuaire : la forme exacte de ce qui arrive, qui scintille doucement. */
import { cn } from '@/lib/utils'

import './annuaire.css'

const Os = ({ className }: { className: string }) => <span className={cn('squelette block', className)} />

/** Des cartes de pro (`CartePrestataire`) en attente. */
export function SqueletteCartes({ nombre = 3, className }: { nombre?: number; className?: string }) {
  return (
    <ul role="status" aria-label="Chargement des pros…" className={cn('grid gap-3', className)}>
      {Array.from({ length: nombre }, (_, i) => (
        <li key={i} className="rounded-[22px] bg-card p-4 shadow-carte">
          <div className="flex gap-3.5">
            <Os className="size-16 shrink-0 rounded-[20px]" />
            <div className="flex-1 space-y-2.5 pt-1">
              <div className="flex justify-between gap-3">
                <Os className="h-4 w-2/5 rounded-full" />
                <Os className="h-6 w-16 rounded-full" />
              </div>
              <Os className="h-3 w-1/3 rounded-full" />
              <Os className="h-6 w-24 rounded-full" />
            </div>
          </div>
          <div className="mt-3.5 flex items-center justify-between border-t border-border/60 pt-3">
            <Os className="h-3 w-28 rounded-full" />
            <span className="flex gap-2">
              <Os className="size-11 rounded-full" />
              <Os className="size-11 rounded-full" />
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Le carrousel « Pros près de vous » en attente. */
export function SqueletteProches() {
  return (
    <ul role="status" aria-label="Chargement des pros proches…" className="flex gap-3 overflow-hidden pt-1 pb-3">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="w-[164px] shrink-0 overflow-hidden rounded-[22px] bg-card shadow-carte">
          <span className="block h-14 bg-muted/60" />
          <span className="flex flex-col items-center gap-2 px-3 pb-4">
            <Os className="-mt-9 size-[72px] rounded-full ring-4 ring-card" />
            <Os className="h-3.5 w-24 rounded-full" />
            <Os className="h-3 w-16 rounded-full" />
            <Os className="h-6 w-20 rounded-full" />
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Le profil public en attente : l'en-tête, puis deux blocs. */
export function SqueletteProfil() {
  return (
    <div role="status" aria-label="Chargement du profil…" className="space-y-6">
      <div className="overflow-hidden rounded-[28px] bg-card shadow-carte">
        <span className="block h-28 bg-muted/60 sm:h-32" />
        <div className="flex flex-col items-center gap-3 px-5 pb-6">
          <Os className="-mt-16 size-32 rounded-full ring-[5px] ring-card" />
          <Os className="h-7 w-48 rounded-full" />
          <Os className="h-3.5 w-32 rounded-full" />
          <div className="mt-2 grid w-full max-w-md grid-cols-3 gap-2">
            <Os className="h-[72px] rounded-2xl" />
            <Os className="h-[72px] rounded-2xl" />
            <Os className="h-[72px] rounded-2xl" />
          </div>
          <Os className="mt-1 h-14 w-full max-w-md rounded-full" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Os className="h-48 rounded-[22px]" />
        <Os className="h-48 rounded-[22px]" />
      </div>
    </div>
  )
}
