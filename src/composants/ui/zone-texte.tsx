import { type ComponentProps, useId } from 'react'

import { cn } from '@/lib/utils'

type ZoneTexteProps = ComponentProps<'textarea'> & {
  libelle: string
  erreur?: string | undefined
  aide?: string
}

export function ZoneTexte({ libelle, erreur, aide, className, id, ...props }: ZoneTexteProps) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  return (
    <div className="space-y-1.5">
      <label htmlFor={identifiant} className="text-sm font-medium">
        {libelle}
      </label>
      <textarea
        id={identifiant}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur || aide ? idMessage : undefined}
        className={cn(
          'min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive',
          className,
        )}
        {...props}
      />
      {(erreur || aide) && (
        <p id={idMessage} className={cn('text-sm', erreur ? 'text-destructive' : 'text-muted-foreground')}>
          {erreur ?? aide}
        </p>
      )}
    </div>
  )
}
