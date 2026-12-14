import { useId } from 'react'

import { cn } from '@/lib/utils'

/** Plusieurs choix parmi une liste (métiers, communes), en grosses cases faciles à toucher. */
export function Cases<T extends string>({
  libelle,
  options,
  valeurs,
  surChangement,
  erreur,
  aide,
}: {
  libelle: string
  options: Readonly<Record<T, string>>
  valeurs: readonly T[]
  surChangement: (valeurs: T[]) => void
  erreur?: string | undefined
  aide?: string
}) {
  const id = useId()
  const basculer = (valeur: T) =>
    surChangement(valeurs.includes(valeur) ? valeurs.filter((v) => v !== valeur) : [...valeurs, valeur])

  return (
    <fieldset className="space-y-1.5" aria-describedby={erreur || aide ? `${id}-message` : undefined}>
      <legend className="text-sm font-medium">{libelle}</legend>
      <div className="flex flex-wrap gap-2 pt-1">
        {(Object.entries(options) as [T, string][]).map(([valeur, texte]) => (
          <label
            key={valeur}
            className={cn(
              'flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
              valeurs.includes(valeur) && 'border-primary bg-primary/10 font-medium',
            )}
          >
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={valeurs.includes(valeur)}
              onChange={() => basculer(valeur)}
            />
            {texte}
          </label>
        ))}
      </div>
      {(erreur || aide) && (
        <p id={`${id}-message`} className={cn('text-sm', erreur ? 'text-destructive' : 'text-muted-foreground')}>
          {erreur ?? aide}
        </p>
      )}
    </fieldset>
  )
}
