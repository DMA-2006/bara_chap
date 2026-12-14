import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Assemble des classes Tailwind sans conflit (convention shadcn/ui). */
export function cn(...classes: ClassValue[]): string {
  return twMerge(clsx(classes))
}
