/**
 * Le dessin d'un marqueur de carte (rendu par React dans l'icône Leaflet, via un portail) :
 * point bleu « Vous », épingle rouge BARA'CHAP, pastille colorée d'un service.
 * Toutes les couleurs passent par `style` (CSSOM), jamais par un attribut HTML : CSP stricte.
 */
import { styleMetier } from '@/composants/icones-metiers'
import { cn } from '@/lib/utils'

import type { MarqueurCarte } from './types'

export function ContenuMarqueur({ marqueur: m }: { marqueur: MarqueurCarte }) {
  if (m.genre === 'vous') {
    return (
      <span className="relative flex size-6 items-center justify-center" aria-label={m.libelle} role="img">
        <span className="carte-pulse absolute inset-0 rounded-full bg-[#0A84FF]/45" aria-hidden />
        <span className="relative size-4 rounded-full bg-[#0A84FF] shadow-[0_1px_4px_rgb(0_0_0/0.35)] ring-[3px] ring-white" />
      </span>
    )
  }

  if (m.genre === 'epingle') {
    return (
      <span className="carte-chute relative block h-[50px] w-10" aria-label={m.libelle} role="img">
        <svg viewBox="0 0 40 50" className="size-full drop-shadow-[0_6px_6px_rgb(120_10_10/0.35)]" aria-hidden>
          <path
            d="M20 49c-1.2 0-2-.8-2.6-1.8C12.7 39.6 3 30.6 3 19.5 3 10 10.6 2 20 2s17 8 17 17.5c0 11.1-9.7 20.1-14.4 27.7-.6 1-1.4 1.8-2.6 1.8Z"
            fill="#E21B23"
            stroke="#B3121A"
            strokeWidth="1.5"
          />
          <circle cx="20" cy="19.5" r="7" fill="#fff" />
        </svg>
      </span>
    )
  }

  // Pastille d'un prestataire.
  const style = m.metier ? styleMetier(m.metier) : null
  const Pictogramme = style?.icone
  const couleur = m.couleur ?? style?.teinte ?? '#E21B23'
  return (
    <span className="relative flex size-[52px] items-center justify-center">
      {m.actif && (
        <span className="absolute bottom-[calc(100%-2px)] left-1/2 max-w-48 -translate-x-1/2 animate-ressort truncate rounded-full bg-card px-3 py-1 text-[13px] font-bold whitespace-nowrap text-foreground shadow-flottant">
          {m.libelle}
        </span>
      )}
      <span
        style={{ backgroundColor: couleur }}
        className={cn(
          'flex items-center justify-center rounded-full text-white ring-[3px] ring-white transition-[width,height] duration-200',
          'shadow-[0_6px_14px_-4px_rgb(40_20_10/0.45)]',
          m.actif ? 'size-12' : 'size-9',
        )}
      >
        {Pictogramme ? (
          <Pictogramme weight="fill" className={m.actif ? 'size-6' : 'size-[18px]'} aria-hidden />
        ) : (
          <span className="text-xs font-bold">{m.initiales ?? '?'}</span>
        )}
      </span>
    </span>
  )
}
