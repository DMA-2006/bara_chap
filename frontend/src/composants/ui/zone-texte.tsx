import { type ComponentProps, useId } from 'react'

import { cn } from '@/lib/utils'

import { classesLibelle, classesSaisie } from './saisie'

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
    <div className="space-y-2">
      <label htmlFor={identifiant} className={classesLibelle}>
        {libelle}
      </label>
      <textarea
        id={identifiant}
        aria-invalid={erreur ? true : undefined}
        aria-describedby={erreur || aide ? idMessage : undefined}
        className={cn(classesSaisie, 'min-h-32 py-3 leading-relaxed', className)}
        {...props}
      />
      {(erreur || aide) && (
        <p
          id={idMessage}
          className={cn('text-[13px]', erreur ? 'font-medium text-destructive' : 'text-muted-foreground')}
        >
          {erreur ?? aide}
        </p>
      )}
    </div>
  )
}
