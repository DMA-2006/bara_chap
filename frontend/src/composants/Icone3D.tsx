import { createElement } from 'react'

import { cn } from '@/lib/utils'

import { type NomIcone3D, pictogramme } from './icones3d'

/**
 * Un pictogramme décoratif (le texte à côté dit déjà ce qu'il représente).
 * Trait fin en duotone, couleur du texte courant : `className="size-6 text-primary"`.
 */
export function Icone3D({ nom, className }: { nom: NomIcone3D; className?: string }) {
  return createElement(pictogramme(nom), {
    weight: 'duotone',
    'aria-hidden': true,
    className: cn('size-10 shrink-0', className),
  })
}
