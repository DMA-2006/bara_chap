/**
 * EtiquettePlusCode — le Plus Code court d'un lieu (« 8WP6+HC Yopougon ») dans une pilule, avec
 * un bouton « Copier ». Le code s'écrit ou se dicte ; il n'ouvre aucune autre application.
 *
 *   <EtiquettePlusCode point={{ latitude, longitude }} commune="Yopougon" />
 *
 * Props : `point`, `commune?` (libellé affiché après le code), `className`.
 */
import { Check, Copy } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'

import type { PointGeo } from '@/lib/geo/distance'
import { plusCodeAffiche } from '@/lib/geo/pluscode'
import { cn } from '@/lib/utils'

export function EtiquettePlusCode({
  point,
  commune,
  className,
}: {
  point: PointGeo
  commune?: string | null | undefined
  className?: string
}) {
  const texte = plusCodeAffiche(point.latitude, point.longitude, commune)
  const [copie, setCopie] = useState(false)

  useEffect(() => {
    if (!copie) return
    const minuterie = window.setTimeout(() => setCopie(false), 1800)
    return () => window.clearTimeout(minuterie)
  }, [copie])

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(true)
    } catch {
      // Presse-papiers refusé (hors https) : le code reste lisible et sélectionnable.
    }
  }

  return (
    <span
      className={cn(
        'inline-flex h-9 max-w-full items-center gap-1 rounded-full bg-muted pl-3 text-[13px] font-semibold',
        className,
      )}
    >
      <span className="text-muted-foreground">Code lieu</span>
      <span className="truncate font-mono tracking-tight select-all">{texte}</span>
      <button
        type="button"
        onClick={() => void copier()}
        aria-label={copie ? 'Code copié' : 'Copier le code du lieu'}
        className="group -my-1 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none"
      >
        <span className="flex size-7 items-center justify-center rounded-full bg-card text-foreground shadow-carte transition-transform group-focus-visible:ring-2 group-focus-visible:ring-ring group-active:scale-90">
          {copie ? (
            <Check className="size-3.5 animate-ressort text-succes" weight="bold" aria-hidden />
          ) : (
            <Copy className="size-3.5" weight="bold" aria-hidden />
          )}
        </span>
      </button>
    </span>
  )
}
