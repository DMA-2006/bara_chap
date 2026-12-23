/**
 * La barre d'écriture d'un fil, comme dans les messageries qu'on connaît :
 *
 * - du texte : le bouton envoie ;
 * - rien d'écrit : le bouton est un micro. On le maintient pour parler, on relâche pour
 *   envoyer ; glisser à gauche annule, glisser vers le haut verrouille (on peut lâcher, puis
 *   envoyer ou jeter). Au clavier, Entrée sur le micro enregistre directement verrouillé ;
 * - le trombone joint des photos (envoyées nettes) ou des PDF, l'appareil photo en prend une.
 *
 * Tout passe par la file d'envoi : sans réseau, le message attend et repart.
 */
import {
  CaretLeft,
  CaretUp,
  Camera,
  LockSimple,
  Microphone,
  PaperPlaneTilt,
  Paperclip,
  Trash,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'

import { envoyerFichierMessage, envoyerMessage } from '@/api/demandes'
import { DUREE_MAX_SECONDES, enregistrementPossible, useEnregistreur } from '@/lib/enregistreur'
import { compresserPhoto } from '@/lib/photo'
import { cn } from '@/lib/utils'

import { DUREE_MIN_MS, formaterDuree, genreDuFichier, lireGeste, SEUIL_ANNULER } from './onde'

/** 5 Mo : la limite du serveur pour un document. */
const TAILLE_MAX_DOCUMENT = 5 * 1024 * 1024
const BARRES_DIRECT = 32

type Mode = 'saisie' | 'tenu' | 'verrouille'

export function Composeur({ demandeId }: { demandeId: string }) {
  const [texte, setTexte] = useState('')
  const [mode, setMode] = useState<Mode>('saisie')
  const [decalage, setDecalage] = useState({ x: 0, y: 0 })
  const [avis, setAvis] = useState<string | null>(null)
  const [niveaux, setNiveaux] = useState<number[]>([])
  const fichiers = useRef<HTMLInputElement>(null)
  const appareil = useRef<HTMLInputElement>(null)
  const appui = useRef({ x: 0, y: 0, t: 0, relache: false })

  const { etat, secondes, demarrer, arreter, annuler, niveau } = useEnregistreur((note) => {
    void envoyerFichierMessage(demandeId, { blob: note, genre: 'vocal' })
  })
  const micro = enregistrementPossible() && etat !== 'indisponible'
  const enregistre = mode !== 'saisie'

  // L'avis s'efface tout seul.
  useEffect(() => {
    if (!avis) return
    const minuterie = window.setTimeout(() => setAvis(null), 3500)
    return () => window.clearTimeout(minuterie)
  }, [avis])

  const etatAvant = useRef(etat)
  useEffect(() => {
    const avant = etatAvant.current
    etatAvant.current = etat
    if (etat === avant) return
    // oxlint-disable-next-line react/set-state-in-effect -- réaction à l'enregistreur, système externe
    if (etat !== 'enregistrement') setMode('saisie')
    if (etat === 'refuse') setAvis('Le micro est refusé : autorisez-le dans les réglages du navigateur.')
    else if (etat === 'trop_long') setAvis('Note vocale trop longue : 2 minutes au plus.')
  }, [etat])

  // L'onde en direct : le volume du micro, une barre toutes les ~90 ms.
  useEffect(() => {
    if (etat !== 'enregistrement') return
    let suivant = 0
    let image = 0
    const boucle = (t: number) => {
      if (t >= suivant) {
        suivant = t + 90
        const v = niveau()
        setNiveaux((avant) => [...avant.slice(-(BARRES_DIRECT - 1)), v])
      }
      image = requestAnimationFrame(boucle)
    }
    image = requestAnimationFrame(boucle)
    return () => cancelAnimationFrame(image)
  }, [etat, niveau])

  const commencer = async (verrouille: boolean) => {
    setNiveaux([])
    setDecalage({ x: 0, y: 0 })
    setMode(verrouille ? 'verrouille' : 'tenu')
    vibrer(15)
    await demarrer()
    // Lâché pendant que le navigateur demandait le micro : ce n'était qu'un essai.
    if (!verrouille && appui.current.relache) {
      annuler()
      setMode('saisie')
      setAvis('Maintenez le micro pour parler, relâchez pour envoyer.')
    }
  }

  const jeter = () => {
    annuler()
    setMode('saisie')
    vibrer([10, 40, 10])
  }

  const envoyerVocal = () => {
    arreter()
    setMode('saisie')
  }

  const envoyerTexte = async () => {
    const contenu = texte.trim()
    if (!contenu) return
    setTexte('')
    await envoyerMessage(demandeId, contenu)
  }

  const joindre = async (liste: FileList | null) => {
    for (const fichier of Array.from(liste ?? [])) {
      const genre = genreDuFichier(fichier)
      if (genre === 'photo') {
        const nette = await compresserPhoto(fichier, { nette: true }).catch(() => fichier)
        await envoyerFichierMessage(demandeId, { blob: nette, genre })
      } else if (genre === 'document') {
        if (fichier.size > TAILLE_MAX_DOCUMENT) {
          setAvis(`« ${fichier.name} » est trop lourd : 5 Mo au plus.`)
          continue
        }
        await envoyerFichierMessage(demandeId, { blob: fichier, nom: fichier.name, genre })
      } else {
        setAvis('On peut joindre des photos et des documents PDF.')
      }
    }
  }

  return (
    <div className="relative">
      {avis && (
        <p
          role="alert"
          className="composeur-avis mb-2 rounded-2xl bg-foreground px-4 py-2.5 text-[13px] font-semibold text-background shadow-carte"
        >
          {avis}
        </p>
      )}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void envoyerTexte()
        }}
      >
        <div
          className={cn(
            'relative flex min-h-[52px] flex-1 items-end overflow-hidden rounded-[1.75rem] bg-card shadow-carte transition-shadow',
            !enregistre && 'focus-within:ring-2 focus-within:ring-primary/20',
          )}
        >
          {enregistre ? (
            <Enregistrement
              secondes={secondes}
              niveaux={niveaux}
              verrouille={mode === 'verrouille'}
              glisse={decalage.x}
              surJeter={jeter}
            />
          ) : (
            <>
              <button
                type="button"
                onClick={() => fichiers.current?.click()}
                aria-label="Joindre une photo ou un document PDF"
                className="flex size-[52px] shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-primary"
              >
                <Paperclip className="size-[22px] -rotate-45" weight="bold" aria-hidden />
              </button>
              <label className="sr-only" htmlFor={`message-${demandeId}`}>
                Votre message
              </label>
              <textarea
                id={`message-${demandeId}`}
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                onKeyDown={(e) => {
                  // Sur ordinateur, Entrée envoie et Maj+Entrée va à la ligne.
                  if (e.key === 'Enter' && !e.shiftKey && window.matchMedia?.('(pointer: fine)').matches) {
                    e.preventDefault()
                    void envoyerTexte()
                  }
                }}
                maxLength={2000}
                rows={1}
                placeholder="Message"
                className="field-sizing-content max-h-40 min-h-[52px] flex-1 resize-none bg-transparent py-3.5 text-base placeholder:text-muted-foreground/70 focus-visible:outline-none"
              />
              {!texte && (
                <button
                  type="button"
                  onClick={() => appareil.current?.click()}
                  aria-label="Prendre une photo"
                  className="flex size-[52px] shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-primary"
                >
                  <Camera className="size-[22px]" weight="bold" aria-hidden />
                </button>
              )}
            </>
          )}
        </div>

        <div className="relative size-[52px] shrink-0">
          {mode === 'tenu' && <Verrou montee={decalage.y} />}
          {texte.trim() || !micro ? (
            <button
              type="submit"
              disabled={!texte.trim()}
              aria-label="Envoyer le message"
              className="composeur-bouton flex size-full items-center justify-center rounded-full bg-primary text-primary-foreground shadow-rouge transition-transform active:scale-90 disabled:opacity-50"
            >
              <PaperPlaneTilt className="size-[22px]" weight="fill" aria-hidden />
            </button>
          ) : mode === 'verrouille' ? (
            <button
              type="button"
              onClick={envoyerVocal}
              aria-label="Envoyer la note vocale"
              className="composeur-bouton flex size-full items-center justify-center rounded-full bg-primary text-primary-foreground shadow-rouge transition-transform active:scale-90"
            >
              <PaperPlaneTilt className="size-[22px]" weight="fill" aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              aria-label="Note vocale : maintenir pour parler, relâcher pour envoyer"
              onClick={(e) => {
                // Clavier (Entrée, Espace) : pas de doigt à maintenir, on enregistre verrouillé.
                if (e.detail === 0 && mode === 'saisie') void commencer(true)
              }}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                e.preventDefault()
                e.currentTarget.setPointerCapture(e.pointerId)
                appui.current = { x: e.clientX, y: e.clientY, t: performance.now(), relache: false }
                void commencer(false)
              }}
              onPointerMove={(e) => {
                if (mode !== 'tenu') return
                const dx = Math.min(0, e.clientX - appui.current.x)
                const dy = Math.min(0, e.clientY - appui.current.y)
                const geste = lireGeste(dx, dy)
                if (geste === 'annuler') jeter()
                else if (geste === 'verrouiller') {
                  setMode('verrouille')
                  vibrer(20)
                } else setDecalage({ x: dx, y: dy })
              }}
              onPointerUp={() => {
                appui.current.relache = true
                if (mode !== 'tenu') return
                if (performance.now() - appui.current.t < DUREE_MIN_MS) {
                  annuler()
                  setMode('saisie')
                  setAvis('Maintenez le micro pour parler, relâchez pour envoyer.')
                } else envoyerVocal()
              }}
              onPointerCancel={() => {
                appui.current.relache = true
                if (mode === 'tenu') jeter()
              }}
              className={cn(
                'composeur-bouton flex size-full touch-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-rouge transition-transform select-none',
                mode === 'tenu' && 'composeur-micro-actif scale-[1.45]',
              )}
            >
              <Microphone className="size-[22px]" weight="fill" aria-hidden />
            </button>
          )}
        </div>
      </form>

      <input
        ref={fichiers}
        type="file"
        accept="image/*,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          void joindre(e.currentTarget.files)
          e.currentTarget.value = ''
        }}
      />
      <input
        ref={appareil}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          void joindre(e.currentTarget.files)
          e.currentTarget.value = ''
        }}
      />
    </div>
  )
}

/** Pendant l'enregistrement : le temps, l'onde en direct, et comment annuler. */
function Enregistrement({
  secondes,
  niveaux,
  verrouille,
  glisse,
  surJeter,
}: {
  secondes: number
  niveaux: readonly number[]
  verrouille: boolean
  glisse: number
  surJeter: () => void
}) {
  const vers = Math.min(1, -glisse / SEUIL_ANNULER)
  return (
    <div className="composeur-enregistrement flex min-h-[52px] w-full items-center gap-3 pr-4 pl-2">
      {verrouille ? (
        <button
          type="button"
          onClick={surJeter}
          aria-label="Jeter la note vocale"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-destructive hover:bg-destructive/10"
        >
          <Trash className="size-[22px]" weight="bold" aria-hidden />
        </button>
      ) : (
        <span className="ml-2 size-2.5 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse" aria-hidden />
      )}
      <span
        role="timer"
        aria-label="Durée de la note vocale"
        className="w-10 shrink-0 text-[15px] font-semibold tabular-nums"
      >
        {formaterDuree(secondes)}
      </span>
      {verrouille ? (
        <span aria-hidden className="flex h-7 min-w-0 flex-1 items-center justify-end gap-[2px] overflow-hidden">
          {niveaux.map((v, i) => (
            <span
              key={i}
              className="w-[3px] shrink-0 rounded-full bg-primary/70"
              style={{ height: `${Math.round(12 + v * 88)}%` }}
            />
          ))}
        </span>
      ) : (
        <span
          className="flex min-w-0 flex-1 items-center justify-end gap-1 text-[14px] font-semibold whitespace-nowrap text-muted-foreground"
          style={{ transform: `translateX(${glisse}px)`, opacity: 1 - vers * 0.8 }}
        >
          <CaretLeft className="composeur-glisser size-4" weight="bold" aria-hidden />
          Glisser pour annuler
        </span>
      )}
      <span className="sr-only" aria-live="polite">
        {verrouille ? 'Enregistrement verrouillé' : 'Enregistrement en cours'} · {DUREE_MAX_SECONDES / 60} minutes au
        plus
      </span>
    </div>
  )
}

/** Le cadenas au-dessus du micro : il monte avec le doigt. */
function Verrou({ montee }: { montee: number }) {
  return (
    <span
      aria-hidden
      className="composeur-verrou absolute bottom-[calc(100%+18px)] left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 rounded-full bg-card px-2.5 py-3 text-muted-foreground shadow-carte"
      style={{ transform: `translateY(${Math.max(montee, -60) * 0.6}px)` }}
    >
      <LockSimple className="size-[18px]" weight="bold" />
      <CaretUp className="composeur-monter size-3.5" weight="bold" />
    </span>
  )
}

function vibrer(motif: number | number[]) {
  try {
    navigator.vibrate?.(motif)
  } catch {
    // Pas de vibreur : tant pis.
  }
}
