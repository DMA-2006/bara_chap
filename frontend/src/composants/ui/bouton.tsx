import type { VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

import { variantesBouton } from './variantes-bouton'

export type BoutonProps = ComponentProps<'button'> & VariantProps<typeof variantesBouton>

export function Bouton({ className, variante, taille, type = 'button', ...props }: BoutonProps) {
  return <button type={type} className={cn(variantesBouton({ variante, taille }), className)} {...props} />
}
