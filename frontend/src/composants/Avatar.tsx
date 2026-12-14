import { useState } from 'react'

import { cn } from '@/lib/utils'

/** Six tons doux et chaleureux pour les initiales (texte foncé de la même famille, ≥ 4,5:1). */
const TONS = [
  'bg-orange-100 text-orange-800',
  'bg-rose-100 text-rose-800',
  'bg-emerald-100 text-emerald-800',
  'bg-sky-100 text-sky-800',
  'bg-violet-100 text-violet-800',
  'bg-amber-100 text-amber-900',
] as const

function tonDuNom(nom: string): string {
  let somme = 0
  for (const caractere of nom.trim().toLowerCase()) somme = (somme * 31 + caractere.charCodeAt(0)) >>> 0
  return TONS[somme % TONS.length] ?? TONS[0]
}

/**
 * La photo de profil ; à défaut (ou le temps qu'elle charge), les initiales du nom sur un ton
 * doux choisi d'après le nom : la même personne a toujours la même couleur, jamais un rond vide.
 * Props : `nom`, `photo` (adresse de l'image, ex. `useImageProtegee(...)`, facultative),
 * `className` (taille : `size-10` par défaut ; une couleur de fond passée ici l'emporte).
 */
export function Avatar({ nom, photo, className }: { nom: string; photo?: string | null; className?: string }) {
  const [echec, setEchec] = useState<string | null>(null)
  const initiales = nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0]?.toUpperCase())
    .join('')
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold tracking-tight ring-2 ring-white select-none',
        tonDuNom(nom),
        className,
      )}
    >
      {initiales || '?'}
      {photo && echec !== photo && (
        <img src={photo} alt="" className="absolute inset-0 size-full object-cover" onError={() => setEchec(photo)} />
      )}
    </span>
  )
}
