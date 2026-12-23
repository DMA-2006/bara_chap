import { cn } from '@/lib/utils'

/**
 * Chargement — des squelettes à la forme de ce qui arrive (un reflet les balaie), pour qu'il n'y
 * ait jamais d'écran blanc ni de saut quand les données arrivent. Ils n'apparaissent qu'après un
 * court instant : quand la réponse est rapide, rien ne clignote.
 *
 * Props :
 * - `forme?: 'liste' | 'cartes' | 'fiche' | 'widgets'` : des lignes de liste (par défaut), une
 *   grille de cartes (annuaire, prestataires), une fiche de détail (en-tête puis blocs), ou des
 *   tuiles de tableau de bord ;
 * - `lignes?: number` : le nombre d'éléments (3 par défaut) ; `className`.
 */
export function Chargement({
  lignes = 3,
  forme = 'liste',
  className,
}: {
  lignes?: number
  forme?: 'liste' | 'cartes' | 'fiche' | 'widgets'
  className?: string
}) {
  const elements = Array.from({ length: lignes }, (_, i) => i)
  return (
    <div role="status" aria-label="Chargement…" aria-busy className={cn('animate-squelette', className)}>
      {forme === 'liste' && (
        <div className="overflow-hidden rounded-2xl bg-card shadow-carte">
          {elements.map((i) => (
            <div key={i} className="flex h-[72px] items-center gap-3.5 px-4">
              <div className="squelette size-10 shrink-0 rounded-[12px]" />
              <div
                className={cn('flex h-full flex-1 flex-col justify-center gap-2', i > 0 && 'border-t border-border/60')}
              >
                <div className="squelette h-3 rounded-full" style={{ width: `${46 - (i % 3) * 8}%` }} />
                <div className="squelette h-2.5 rounded-full" style={{ width: `${72 - (i % 2) * 14}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
      {forme === 'cartes' && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {elements.map((i) => (
            <div key={i} className="space-y-4 rounded-2xl bg-card p-4 shadow-carte">
              <div className="flex items-center gap-3">
                <div className="squelette size-14 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="squelette h-3.5 w-3/5 rounded-full" />
                  <div className="squelette h-2.5 w-2/5 rounded-full" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="squelette h-6 w-20 rounded-full" />
                <div className="squelette h-6 w-16 rounded-full" />
              </div>
              <div className="squelette h-11 rounded-full" />
            </div>
          ))}
        </div>
      )}
      {forme === 'widgets' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {elements.map((i) => (
            <div
              key={i}
              className={cn('space-y-3 rounded-2xl bg-card p-4 shadow-carte', i === 0 && 'col-span-2 lg:row-span-2')}
            >
              <div className="squelette size-9 rounded-[11px]" />
              <div className={cn('squelette h-7 w-1/2 rounded-lg', i === 0 && 'h-10')} />
              <div className="squelette h-2.5 w-3/4 rounded-full" />
            </div>
          ))}
        </div>
      )}
      {forme === 'fiche' && (
        <div className="space-y-5">
          <div className="space-y-3">
            <div className="squelette h-6 w-24 rounded-full" />
            <div className="squelette h-8 w-3/4 max-w-md rounded-xl" />
            <div className="squelette h-3 w-1/2 max-w-xs rounded-full" />
          </div>
          {elements.map((i) => (
            <div key={i} className="space-y-3 rounded-2xl bg-card p-5 shadow-carte">
              <div className="squelette h-4 w-1/3 rounded-full" />
              <div className="squelette h-3 w-full rounded-full" />
              <div className="squelette h-3 w-5/6 rounded-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * ChargementPage — le repli d'un écran entier pendant que son code arrive (routes paresseuses) :
 * un grand titre et quelques lignes, à la place exacte du vrai écran.
 */
export function ChargementPage() {
  return (
    <div className="space-y-6">
      <div className="animate-squelette space-y-3 pt-1">
        <div className="squelette h-8 w-2/3 max-w-sm rounded-xl" />
        <div className="squelette h-3 w-1/2 max-w-xs rounded-full" />
      </div>
      <Chargement lignes={4} />
    </div>
  )
}
