/**
 * Un bloc qui apparaît en douceur quand il entre à l'écran (fondu et légère montée), une seule
 * fois. Les enfants marqués `apparition-enfant` suivent en cascade (`--rang` sur chacun).
 * Sans animation demandée (`prefers-reduced-motion`), tout est visible d'emblée (voir le CSS).
 */
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

export function Apparition({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // Sans IntersectionObserver (vieux navigateur), tout est visible d'emblée.
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((entree) => entree.isIntersecting)) {
          setVisible(true)
          observateur.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observateur.observe(element)
    return () => observateur.disconnect()
  }, [])

  return (
    <div ref={ref} data-visible={visible || undefined} className={cn('apparition', className)}>
      {children}
    </div>
  )
}
