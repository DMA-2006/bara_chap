import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

const variantesBouton = cva(
  'inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variante: {
        principal: 'bg-primary text-primary-foreground hover:bg-primary/90',
        contour: 'border bg-background hover:bg-muted',
        discret: 'hover:bg-muted',
        danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
      },
      taille: {
        normale: 'h-11 px-4',
        petite: 'h-9 px-3',
      },
    },
    defaultVariants: { variante: 'principal', taille: 'normale' },
  },
)

export type BoutonProps = ComponentProps<'button'> & VariantProps<typeof variantesBouton>

export function Bouton({ className, variante, taille, type = 'button', ...props }: BoutonProps) {
  return <button type={type} className={cn(variantesBouton({ variante, taille }), className)} {...props} />
}
