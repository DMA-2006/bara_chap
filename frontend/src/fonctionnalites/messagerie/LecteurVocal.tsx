/**
 * Une note vocale dans une bulle : lecture / pause, l'onde du vrai son (qui se remplit en
 * jouant, et où l'on touche pour avancer), la durée et la vitesse ×1 / ×1,5 / ×2.
 */
import { Pause, Play } from '@phosphor-icons/react'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { requeteContenuPiece } from '@/api/demandes'
import { useAdresseLocale } from '@/lib/apercu'
import { cn } from '@/lib/utils'

import { formaterDuree, ondeParDefaut, picsAudio } from './onde'

const VITESSES = [1, 1.5, 2] as const

/** L'onde et la durée, lues une fois dans le son (la durée des WebM de Chrome est inconnue). */
const requeteOnde = (pieceId: string, son: Blob | undefined) =>
  queryOptions({
    queryKey: ['pieces', pieceId, 'onde'],
    enabled: Boolean(son),
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      const Contexte = globalThis.AudioContext as typeof AudioContext | undefined
      if (!son || !Contexte) return null
      const contexte = new Contexte()
      try {
        const audio = await contexte.decodeAudioData(await son.arrayBuffer())
        return { pics: picsAudio(audio.getChannelData(0)), duree: audio.duration }
      } finally {
        void contexte.close().catch(() => undefined)
      }
    },
  })

export function LecteurVocal({ pieceId, deMoi }: { pieceId: string; deMoi: boolean }) {
  const { data: son } = useQuery(requeteContenuPiece(pieceId))
  const adresse = useAdresseLocale(son)
  const { data: onde } = useQuery(requeteOnde(pieceId, son))
  const audio = useRef<HTMLAudioElement>(null)
  const [enLecture, setEnLecture] = useState(false)
  const [position, setPosition] = useState(0)
  const [dureeLue, setDureeLue] = useState(0)
  const [vitesse, setVitesse] = useState<(typeof VITESSES)[number]>(1)

  const duree = onde?.duree ?? (Number.isFinite(dureeLue) ? dureeLue : 0)
  const progres = duree > 0 ? Math.min(1, position / duree) : 0
  const pics = onde?.pics ?? ondeParDefaut()

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = vitesse
  }, [vitesse])

  const basculer = () => {
    const element = audio.current
    if (!element) return
    if (element.paused) void element.play().catch(() => setEnLecture(false))
    else element.pause()
  }
  const allerA = (part: number) => {
    const element = audio.current
    if (!element || duree <= 0) return
    element.currentTime = Math.max(0, Math.min(1, part)) * duree
    setPosition(element.currentTime)
  }

  return (
    <div className="flex w-[min(260px,62vw)] items-center gap-2.5 py-0.5">
      {adresse && (
        <audio
          ref={audio}
          src={adresse}
          preload="metadata"
          onPlay={() => setEnLecture(true)}
          onPause={() => setEnLecture(false)}
          onEnded={() => {
            setEnLecture(false)
            setPosition(0)
          }}
          onTimeUpdate={(e) => setPosition(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDureeLue(e.currentTarget.duration)}
        />
      )}
      <button
        type="button"
        onClick={basculer}
        disabled={!adresse}
        aria-label={enLecture ? 'Mettre en pause la note vocale' : 'Écouter la note vocale'}
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 disabled:opacity-50',
          deMoi ? 'bg-white text-primary' : 'bg-primary text-primary-foreground',
        )}
      >
        {enLecture ? (
          <Pause className="size-[18px]" weight="fill" aria-hidden />
        ) : (
          <Play className="ml-0.5 size-[18px]" weight="fill" aria-hidden />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={adresse ? 0 : -1}
          aria-label="Position dans la note vocale"
          aria-valuemin={0}
          aria-valuemax={Math.round(duree)}
          aria-valuenow={Math.round(position)}
          aria-valuetext={`${formaterDuree(position)} sur ${formaterDuree(duree)}`}
          onPointerDown={(e) => {
            const cadre = e.currentTarget.getBoundingClientRect()
            allerA((e.clientX - cadre.left) / cadre.width)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') allerA(progres + 0.1)
            else if (e.key === 'ArrowLeft') allerA(progres - 0.1)
            else return
            e.preventDefault()
          }}
          className="flex h-8 cursor-pointer touch-none items-center gap-[2px] rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {pics.map((pic, i) => (
            <span
              key={i}
              className={cn(
                'vocal-barre min-w-[2px] flex-1 rounded-full transition-colors duration-150',
                i / pics.length < progres
                  ? deMoi
                    ? 'bg-white'
                    : 'bg-primary'
                  : deMoi
                    ? 'bg-white/40'
                    : 'bg-foreground/20',
              )}
              style={{ height: `${Math.round(12 + pic * 88)}%`, animationDelay: `${i * 18}ms` }}
            />
          ))}
        </div>
        <div
          className={cn(
            'mt-0.5 flex items-center justify-between text-[11px] font-semibold tabular-nums',
            deMoi ? 'text-white/80' : 'text-muted-foreground',
          )}
        >
          <span>{formaterDuree(enLecture || position > 0 ? position : duree)}</span>
          <button
            type="button"
            onClick={() => setVitesse(VITESSES[(VITESSES.indexOf(vitesse) + 1) % VITESSES.length]!)}
            aria-label={`Vitesse de lecture : ×${vitesse}`}
            className={cn('rounded-full px-1.5 py-px', deMoi ? 'bg-white/20' : 'bg-muted')}
          >
            ×{String(vitesse).replace('.', ',')}
          </button>
        </div>
      </div>
    </div>
  )
}
