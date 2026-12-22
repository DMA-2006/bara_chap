import { Eye, EyeSlash } from '@phosphor-icons/react'
import { type ComponentProps, useId, useState } from 'react'

import { cn } from '@/lib/utils'

import { classesLibelle, classesSaisie } from './saisie'

type Props = Omit<ComponentProps<'input'>, 'type'> & { libelle: string; erreur?: string | undefined; aide?: string }

/** Saisie de mot de passe, avec un bouton pour l'afficher (utile au téléphone). */
export function ChampMotDePasse({ libelle, erreur, aide, className, id, ...props }: Props) {
  const genere = useId()
  const identifiant = id ?? genere
  const idMessage = `${identifiant}-message`
  const [visible, setVisible] = useState(false)
  return (
    <div className="space-y-2">
      <label htmlFor={identifiant} className={classesLibelle}>
        {libelle}
      </label>
      {/* `data-mot-de-passe` : le cadre des pages d'accès y lit si le mot de passe se voit. */}
      <div className="relative" data-mot-de-passe={visible ? 'visible' : 'cache'}>
        <input
          id={identifiant}
          type={visible ? 'text' : 'password'}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur || aide ? idMessage : undefined}
          className={cn(classesSaisie, 'h-12 pr-12', className)}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeSlash className="size-[18px]" aria-hidden /> : <Eye className="size-[18px]" aria-hidden />}
        </button>
      </div>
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
