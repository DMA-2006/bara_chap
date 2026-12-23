/**
 * Saisie d'un code secret à la Wave : des pastilles qui se remplissent en rouge avec un petit
 * rebond, et un pavé numérique à l'écran (le clavier du téléphone ne s'ouvre pas). Les quatre
 * pastilles passent au vert quand le code est complet. Sur ordinateur, les touches chiffres et
 * Retour arrière marchent aussi.
 */
import { Backspace } from '@phosphor-icons/react'
import { useEffect, useEffectEvent, useRef } from 'react'

import { cn } from '@/lib/utils'

const TOUCHES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

/** Laisse voir la dernière case remplie avant de passer à la suite. */
const DELAI_FIN_MS = 180

export function PaveCode({
  valeur,
  onChange,
  onComplet,
  libelle,
  longueur = 4,
  erreur,
}: {
  valeur: string
  onChange: (valeur: string) => void
  /** Appelé quand toutes les cases sont remplies. */
  onComplet: (code: string) => void
  libelle: string
  longueur?: number
  erreur?: string | null | undefined
}) {
  const fin = useRef<number | undefined>(undefined)
  const plein = valeur.length >= longueur
  useEffect(() => () => window.clearTimeout(fin.current), [])

  const ajouter = (chiffre: string) => {
    if (valeur.length >= longueur) return
    const suite = valeur + chiffre
    onChange(suite)
    if (suite.length === longueur) fin.current = window.setTimeout(() => onComplet(suite), DELAI_FIN_MS)
  }
  const effacer = () => onChange(valeur.slice(0, -1))

  // Les mêmes gestes au clavier physique.
  const surTouche = useEffectEvent((evenement: KeyboardEvent) => {
    if (evenement.ctrlKey || evenement.metaKey || evenement.altKey) return
    if (/^\d$/.test(evenement.key)) ajouter(evenement.key)
    else if (evenement.key === 'Backspace') effacer()
    else return
    evenement.preventDefault()
  })
  useEffect(() => {
    const ecouteur = (evenement: KeyboardEvent) => surTouche(evenement)
    window.addEventListener('keydown', ecouteur)
    return () => window.removeEventListener('keydown', ecouteur)
  }, [])

  return (
    // `data-mot-de-passe` : la mascotte des pages d'accès ne regarde pas le code.
    <div className="space-y-7" data-mot-de-passe="cache">
      <div role="group" aria-label={libelle} className="space-y-3">
        <div className="flex justify-center gap-4" aria-hidden>
          {Array.from({ length: longueur }, (_, i) => {
            const remplie = i < valeur.length
            return (
              <span
                key={i}
                className={cn(
                  'flex size-14 items-center justify-center rounded-2xl transition-all duration-200',
                  erreur
                    ? 'bg-destructive/8 ring-2 ring-destructive'
                    : plein
                      ? 'bg-succes/12 ring-2 ring-succes'
                      : remplie
                        ? 'bg-primary-doux ring-2 ring-primary'
                        : i === valeur.length
                          ? 'bg-card ring-2 ring-primary/50'
                          : 'bg-muted ring-1 ring-border',
                )}
              >
                <span
                  className={cn(
                    'size-4 rounded-full transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
                    remplie ? 'scale-100' : 'scale-0',
                    erreur ? 'bg-destructive' : plein ? 'bg-succes' : 'bg-primary',
                  )}
                />
              </span>
            )
          })}
        </div>
        <p className="sr-only" aria-live="polite">
          {`${valeur.length} chiffre${valeur.length > 1 ? 's' : ''} saisi${valeur.length > 1 ? 's' : ''} sur ${longueur}`}
        </p>
        <p
          role={erreur ? 'alert' : undefined}
          className={cn('min-h-5 text-center text-sm font-medium', erreur ? 'text-destructive' : 'text-transparent')}
        >
          {erreur ?? ' '}
        </p>
      </div>

      <div className="mx-auto grid max-w-[17.5rem] grid-cols-3 gap-x-5 gap-y-3.5">
        {TOUCHES.map((chiffre) => (
          <ToucheChiffre key={chiffre} chiffre={chiffre} onClick={() => ajouter(chiffre)} desactive={plein} />
        ))}
        <span aria-hidden />
        <ToucheChiffre chiffre="0" onClick={() => ajouter('0')} desactive={plein} />
        <button
          type="button"
          onClick={effacer}
          disabled={valeur.length === 0}
          aria-label="Effacer le dernier chiffre"
          className="flex size-[68px] items-center justify-center justify-self-center rounded-full text-foreground transition-all duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 disabled:opacity-30"
        >
          <Backspace className="size-7" weight="duotone" aria-hidden />
        </button>
      </div>
    </div>
  )
}

function ToucheChiffre({ chiffre, onClick, desactive }: { chiffre: string; onClick: () => void; desactive: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      className="flex size-[68px] items-center justify-center justify-self-center rounded-full bg-card text-[28px] font-semibold tabular-nums text-foreground shadow-carte ring-1 ring-border/70 transition-all duration-100 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-90 active:bg-primary active:text-white disabled:opacity-60"
    >
      {chiffre}
    </button>
  )
}
