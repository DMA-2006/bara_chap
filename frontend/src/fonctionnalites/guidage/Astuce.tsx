/**
 * Astuce — une bulle discrète qui pointe un élément (« Touchez ici pour… »), affichée une seule
 * fois : elle est mémorisée dès sa première apparition (memoire.ts) et se ferme d'un toucher.
 *
 * Props :
 * - `id: string` : identifiant stable de l'astuce (mémorisation), ex. `'client-exposer'` ;
 * - `texte: ReactNode` : une phrase courte ;
 * - `children` : l'élément pointé (la bulle se place par rapport à lui) ;
 * - `cote?: 'haut' | 'bas'` : bulle au-dessus (par défaut) ou en dessous ;
 * - `alignement?: 'debut' | 'centre' | 'fin'` : bord de la bulle aligné sur l'élément ;
 * - `actif?: boolean` : `false` retient la bulle (ex. tant que l'écran de bienvenue est ouvert) ;
 * - `className` : appliqué à l'enveloppe.
 */
import { X } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

import { dejaVu, marquerVu } from './memoire'

const ALIGNEMENTS = {
  debut: { bulle: 'left-0', fleche: 'left-5' },
  centre: { bulle: 'left-1/2 -translate-x-1/2', fleche: 'left-1/2 -translate-x-1/2' },
  fin: { bulle: 'right-0', fleche: 'right-5' },
} as const

export function Astuce({
  id,
  texte,
  children,
  cote = 'haut',
  alignement = 'centre',
  actif = true,
  className,
}: {
  id: string
  texte: ReactNode
  children: ReactNode
  cote?: 'haut' | 'bas'
  alignement?: keyof typeof ALIGNEMENTS
  actif?: boolean
  className?: string
}) {
  const sujet = `astuce:${id}`
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!actif || dejaVu(sujet)) return
    // Une seconde après l'arrivée, pour ne pas surprendre ; mémorisée aussitôt affichée.
    const minuterie = setTimeout(() => {
      setVisible(true)
      marquerVu(sujet)
    }, 900)
    return () => clearTimeout(minuterie)
  }, [actif, sujet])

  const { bulle, fleche } = ALIGNEMENTS[alignement]
  return (
    <span className={cn('relative inline-flex', className)}>
      {children}
      {visible && actif && (
        <span
          role="status"
          className={cn(
            'absolute z-50 flex w-max max-w-[15rem] animate-ressort items-start gap-2 rounded-2xl bg-encre py-2.5 pr-1.5 pl-3.5 text-left text-[13px] leading-snug font-semibold text-white shadow-flottant',
            cote === 'haut' ? 'bottom-[calc(100%+12px)]' : 'top-[calc(100%+12px)]',
            bulle,
          )}
        >
          <span
            aria-hidden
            className={cn(
              'absolute size-3 rotate-45 rounded-[2px] bg-encre',
              cote === 'haut' ? '-bottom-1.5' : '-top-1.5',
              fleche,
            )}
          />
          <span className="relative py-0.5">{texte}</span>
          <button
            type="button"
            onClick={() => setVisible(false)}
            aria-label="Fermer l’astuce"
            className="relative -my-1 flex size-8 shrink-0 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X className="size-3.5" weight="bold" aria-hidden />
          </button>
        </span>
      )}
    </span>
  )
}
