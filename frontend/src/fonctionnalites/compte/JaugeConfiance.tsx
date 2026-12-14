/**
 * La jauge des badges de confiance, sous le nom dans l'en-tête en dégradé : une pastille par
 * badge, qui se remplit en blanc, et un mot qui dit où l'on en est.
 */
import { SealCheck } from '@phosphor-icons/react'

import { cn } from '@/lib/utils'

import { niveauConfiance } from './confiance'

export function JaugeConfiance({ obtenus, total }: { obtenus: number; total: number }) {
  return (
    <div className="mt-6 w-full rounded-2xl bg-white/15 px-4 py-3.5 text-left ring-1 ring-white/25 ring-inset">
      <div className="flex items-center justify-between gap-3 text-[14px]">
        <span className="flex items-center gap-1.5 font-bold">
          <SealCheck className="size-[18px]" weight="fill" aria-hidden />
          Confiance : {niveauConfiance(obtenus, total)}
        </span>
        <span className="font-semibold tabular-nums">
          {obtenus}/{total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Badges de confiance obtenus"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={obtenus}
        className="mt-2.5 flex gap-1.5"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-2 flex-1 rounded-full transition-colors duration-500',
              i < obtenus ? 'bg-white' : 'bg-white/25',
            )}
          />
        ))}
      </div>
    </div>
  )
}
