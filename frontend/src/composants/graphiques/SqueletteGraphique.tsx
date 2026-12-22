/**
 * SqueletteGraphique — la place d'un graphique circulaire pendant le chargement : un anneau
 * gris qui pulse et quelques lignes de légende. Jamais un faux zéro.
 *
 * Props : `lignes?: number` (lignes de légende, 3 par défaut, 0 pour aucune) ;
 * `forme?: 'rond' | 'radar'` ; `className`.
 */
import { cn } from '@/lib/utils'

export function SqueletteGraphique({
  lignes = 3,
  forme = 'rond',
  className,
}: {
  lignes?: number
  forme?: 'rond' | 'radar'
  className?: string
}) {
  return (
    <div
      role="status"
      aria-label="Chargement…"
      className={cn('flex animate-pulse flex-wrap items-center justify-center gap-x-5 gap-y-4', className)}
    >
      {forme === 'radar' ? (
        <svg viewBox="0 0 200 180" className="mx-auto w-full max-w-[300px]" aria-hidden>
          {[80, 56, 32].map((r) => (
            <polygon
              key={r}
              points={Array.from({ length: 6 }, (_, i) => {
                const a = (Math.PI / 3) * i - Math.PI / 2
                return `${100 + r * Math.cos(a)},${90 + r * Math.sin(a)}`
              }).join(' ')}
              fill="none"
              className="stroke-muted"
              strokeWidth={6}
            />
          ))}
        </svg>
      ) : (
        <div className="aspect-square w-[132px] shrink-0 rounded-full border-[16px] border-muted sm:w-[144px]" />
      )}
      {lignes > 0 && (
        <div className="min-w-[170px] flex-1 space-y-3">
          {Array.from({ length: lignes }, (_, i) => (
            <div key={i} className="flex items-center gap-2.5 px-2">
              <div className="size-3 rounded-full bg-muted" />
              <div className="h-3 flex-1 rounded-full bg-muted" />
              <div className="h-4 w-8 rounded-full bg-muted" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
