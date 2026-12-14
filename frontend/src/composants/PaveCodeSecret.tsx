/**
 * PaveCodeSecret — le pavé à 4 chiffres (esprit Wave) pour confirmer une action sensible.
 * FeuilleCodeSecret — le même pavé dans une feuille modale (bas d'écran au téléphone,
 * fenêtre centrée sur ordinateur).
 *
 * PaveCodeSecret, props :
 * - `titre: string` (« Confirmez avec votre code secret ») et `sousTitre?: ReactNode` ;
 * - `onValider: (code: string) => void | Promise<unknown>` : appelé dès le 4e chiffre saisi.
 *   S'il renvoie une promesse (`mutateAsync`), le pavé se vide quand elle échoue ;
 * - `erreur?: string` : message sous les points ; le pavé se vide à chaque nouveau message ;
 * - `chargement?: boolean` : pendant l'envoi, le pavé est figé ;
 * - `bloque?: boolean` : saisie impossible (trop d'erreurs) ; `className`.
 * Le clavier physique marche aussi (chiffres, Retour arrière).
 *
 * FeuilleCodeSecret, props : celles du pavé + `ouvert: boolean` et `onFermer: () => void`
 * (Échap, bouton « Annuler » ou clic sur le fond).
 *
 *   <FeuilleCodeSecret ouvert={ouvert} onFermer={fermer} titre="Code secret"
 *     onValider={(code) => accord.mutateAsync(code)} erreur={message} chargement={accord.isPending} />
 */
import { Backspace, LockKey, X } from '@phosphor-icons/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const LONGUEUR = 4
const TOUCHES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

type PropsPave = {
  titre: string
  sousTitre?: ReactNode
  onValider: (code: string) => void | Promise<unknown>
  erreur?: string | undefined
  chargement?: boolean | undefined
  bloque?: boolean | undefined
  className?: string
}

export function PaveCodeSecret({ titre, sousTitre, onValider, erreur, chargement, bloque, className }: PropsPave) {
  const [code, setCode] = useState('')
  const [erreurSuivie, setErreurSuivie] = useState(erreur)
  const inactif = Boolean(chargement || bloque)

  // Une nouvelle erreur arrive : on vide le pavé pour une nouvelle saisie.
  if (erreur !== erreurSuivie) {
    setErreurSuivie(erreur)
    if (erreur) setCode('')
  }

  function saisir(chiffre: string) {
    if (inactif || code.length >= LONGUEUR) return
    const suite = code + chiffre
    setCode(suite)
    if (suite.length !== LONGUEUR) return
    const envoi = onValider(suite)
    // Code refusé (même message qu'avant, par exemple) : le pavé se vide aussi.
    if (envoi instanceof Promise) envoi.catch(() => setCode(''))
  }
  function effacer() {
    if (!inactif) setCode((c) => c.slice(0, -1))
  }

  // Le clavier physique : réabonné à chaque rendu pour lire le code à jour.
  useEffect(() => {
    function surTouche(evenement: KeyboardEvent) {
      if (evenement.ctrlKey || evenement.metaKey || evenement.altKey) return
      if (/^\d$/.test(evenement.key)) saisir(evenement.key)
      else if (evenement.key === 'Backspace') effacer()
      else return
      evenement.preventDefault()
    }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  })

  const classesTouche =
    'flex h-14 items-center justify-center rounded-full text-2xl font-bold tabular-nums transition-all duration-150 select-none hover:bg-muted active:scale-95 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40'

  return (
    <div className={cn('flex flex-col items-center gap-5 text-center', className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-foreground">
        <LockKey className="size-6" aria-hidden />
      </span>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold tracking-tight">{titre}</h2>
        {sousTitre && <p className="text-sm text-muted-foreground">{sousTitre}</p>}
      </div>

      <div
        role="status"
        aria-label={`${code.length} chiffre${code.length > 1 ? 's' : ''} saisi${code.length > 1 ? 's' : ''} sur ${LONGUEUR}`}
        className="flex gap-4"
      >
        {Array.from({ length: LONGUEUR }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn(
              'size-4 rounded-full transition-all duration-150',
              i < code.length ? 'scale-110 bg-encre' : 'bg-muted ring-1 ring-border',
              erreur && code.length === 0 && 'bg-destructive/15 ring-destructive/40',
            )}
          />
        ))}
      </div>

      <p role="alert" className="min-h-10 max-w-xs text-sm font-medium text-destructive">
        {chargement ? <span className="text-muted-foreground">Vérification…</span> : erreur}
      </p>

      <div className="grid w-full max-w-[17rem] grid-cols-3 gap-x-6 gap-y-2">
        {TOUCHES.map((chiffre) => (
          <button
            key={chiffre}
            type="button"
            disabled={inactif}
            onClick={() => saisir(chiffre)}
            className={classesTouche}
          >
            {chiffre}
          </button>
        ))}
        <span aria-hidden />
        <button type="button" disabled={inactif} onClick={() => saisir('0')} className={classesTouche}>
          0
        </button>
        <button
          type="button"
          disabled={inactif || code.length === 0}
          onClick={() => effacer()}
          aria-label="Effacer le dernier chiffre"
          className={cn(classesTouche, 'text-muted-foreground')}
        >
          <Backspace className="size-6" aria-hidden />
        </button>
      </div>
    </div>
  )
}

export function FeuilleCodeSecret({
  ouvert,
  onFermer,
  ...pave
}: PropsPave & { ouvert: boolean; onFermer: () => void }) {
  const dialogue = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialogue.current
    if (!element) return
    if (ouvert && !element.open) {
      // jsdom ne connaît pas showModal : on se contente alors de l'attribut.
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
    } else if (!ouvert && element.open) {
      if (typeof element.close === 'function') element.close()
      else element.removeAttribute('open')
    }
  }, [ouvert])

  return (
    <dialog
      ref={dialogue}
      aria-label={pave.titre}
      onCancel={(e) => {
        e.preventDefault()
        if (!pave.chargement) onFermer()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !pave.chargement) onFermer()
      }}
      className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-card p-0 text-foreground shadow-flottant backdrop:bg-encre/55 backdrop:backdrop-blur-[2px] sm:m-auto sm:max-w-md sm:rounded-3xl"
    >
      {ouvert && (
        <div className="relative px-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-apparition">
          <span aria-hidden className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-muted sm:hidden" />
          <button
            type="button"
            onClick={onFermer}
            disabled={pave.chargement}
            aria-label="Annuler"
            className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <X className="size-5" weight="bold" aria-hidden />
          </button>
          <PaveCodeSecret {...pave} />
        </div>
      )}
    </dialog>
  )
}
