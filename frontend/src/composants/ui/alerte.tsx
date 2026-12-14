import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export function Alerte({ children, ton = 'erreur' }: { children: ReactNode; ton?: 'erreur' | 'info' }) {
  return (
    <div
      role={ton === 'erreur' ? 'alert' : 'status'}
      className={cn(
        'rounded-md border px-3 py-2 text-sm',
        ton === 'erreur' ? 'border-destructive/40 bg-destructive/5 text-destructive' : 'bg-muted',
      )}
    >
      {children}
    </div>
  )
}
