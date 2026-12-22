/**
 * Mise en page commune aux pages Connexion, Inscription et Mot de passe oublié (v5).
 * Au téléphone : un en-tête chaleureux en dégradé `bg-marque` (le grand titre en blanc, et le
 * Gardien qui passe la tête au-dessus de la carte), puis une carte blanche qui remonte sur
 * l'en-tête avec le formulaire.
 * Sur ordinateur : le dégradé passe dans un panneau à gauche (le Gardien en grand, trois
 * promesses), le formulaire reste à droite sur le fond clair.
 *
 * Le Gardien réagit au formulaire (voir composants/gardien/humeur.ts) : il suit la saisie des
 * yeux, se cache les yeux pendant le mot de passe ou le code secret, jette un œil si on
 * l'affiche, et fait la moue à une erreur.
 */
import { CaretLeft, ChatsCircle, LockKey, SealCheck } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import { type ReactNode, useRef } from 'react'

import { Gardien } from '@/composants/gardien/Gardien'
import { type EtatGardien, PAROLES, useHumeurDuFormulaire } from '@/composants/gardien/humeur'
import { Logo } from '@/composants/Logo'
import { TuileIcone } from '@/composants/TuileIcone'
import { cn } from '@/lib/utils'

const PROMESSES = [
  { icone: SealCheck, teinte: 'vert', titre: 'Des pros vérifiés' },
  { icone: ChatsCircle, teinte: 'bleu', titre: 'Le prix avant les travaux' },
  { icone: LockKey, teinte: 'jaune', titre: 'Votre code secret protège tout' },
] as const

/** Ce que dit le Gardien, dans une bulle blanche (annoncé aux lecteurs d'écran). */
function Bulle({ etat, className }: { etat: EtatGardien; className?: string }) {
  return (
    <p
      aria-live="polite"
      className={cn(
        'relative rounded-2xl bg-white px-3.5 py-2 text-[13px] font-bold whitespace-nowrap text-foreground shadow-[0_10px_24px_-12px_rgb(80_10_10/0.6)]',
        className,
      )}
    >
      <span key={etat.humeur} className="inline-block animate-ressort">
        {PAROLES[etat.humeur]}
      </span>
    </p>
  )
}

function PanneauMarque({ etat }: { etat: EtatGardien }) {
  return (
    <aside className="relative hidden overflow-hidden bg-marque text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:p-12">
      {/* Des ronds translucides, seul ornement du panneau. */}
      <span aria-hidden className="absolute -top-24 -right-24 size-80 rounded-full bg-white/10" />
      <span aria-hidden className="absolute -bottom-40 -left-20 size-112 rounded-full bg-white/7" />
      <Link
        to="/"
        aria-label="Retour à l’accueil"
        className="relative inline-flex w-fit items-center rounded-full bg-white px-3.5 py-1.5 shadow-sm transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Logo className="[&_img:first-child]:size-7 [&_img:last-child]:h-6" />
      </Link>
      <div className="relative max-w-md space-y-9">
        <div className="flex items-end gap-2">
          <Gardien humeur={etat.humeur} regard={etat.regard} className="size-44 shrink-0" />
          <Bulle
            etat={etat}
            className="mb-24 before:absolute before:-left-1.5 before:bottom-3 before:size-3 before:rotate-45 before:bg-white"
          />
        </div>
        <p className="text-[44px] leading-[1.05] font-bold tracking-tight text-balance">
          Un besoin ? Un pro près de chez vous.
        </p>
        <ul className="space-y-3">
          {PROMESSES.map(({ icone, teinte, titre }) => (
            <li key={titre} className="flex items-center gap-3.5 text-[17px] font-semibold">
              <TuileIcone icone={icone} teinte={teinte} className="ring-2 ring-white/70" />
              {titre}
            </li>
          ))}
        </ul>
      </div>
      <p className="relative text-[13px] font-medium text-white/85">Partout en Côte d’Ivoire</p>
    </aside>
  )
}

export function CadreAcces({
  titre,
  sousTitre,
  children,
  pied,
  large = false,
  compact = false,
}: {
  titre: string
  sousTitre?: string
  children: ReactNode
  /** Sous le formulaire : lien vers l'autre page d'accès. */
  pied?: ReactNode
  /** Colonne plus large (inscription, grille des services). */
  large?: boolean
  /** En-tête plus bas au téléphone : la page pose ses propres questions (inscription). */
  compact?: boolean
}) {
  const cadre = useRef<HTMLDivElement>(null)
  const etat = useHumeurDuFormulaire(cadre)
  return (
    <div ref={cadre} className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <PanneauMarque etat={etat} />

      <div className="flex min-h-dvh flex-col lg:items-center lg:justify-center lg:px-12 lg:py-16">
        <header
          className={cn(
            'pt-sur relative overflow-hidden rounded-b-[32px] bg-marque px-5 text-white',
            'lg:w-full lg:rounded-none lg:bg-transparent lg:bg-none lg:p-0 lg:text-foreground',
            large ? 'lg:max-w-120' : 'lg:max-w-104',
            compact ? 'pb-24' : 'pb-28',
          )}
        >
          <span aria-hidden className="absolute -top-20 -right-16 size-56 rounded-full bg-white/10 lg:hidden" />
          <div className="relative flex h-16 items-center justify-between lg:hidden">
            <Link
              to="/"
              aria-label="Retour à l’accueil"
              className="-ml-1 flex size-11 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30 transition-transform ring-inset active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <CaretLeft className="size-5" weight="bold" aria-hidden />
            </Link>
            <span className="text-[15px] font-bold tracking-tight">BARA’CHAP</span>
            <span className="size-11" aria-hidden />
          </div>
          <div className={cn('relative flex items-center gap-4 lg:mb-7', compact ? 'pt-1' : 'pt-3')}>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h1
                className={cn(
                  'leading-[1.1] font-bold tracking-tight text-balance',
                  compact ? 'text-[26px] lg:text-[30px]' : 'text-[30px] lg:text-[34px]',
                )}
              >
                {titre}
              </h1>
              {sousTitre && (
                <p className="text-[15px] leading-snug font-medium text-white/90 lg:text-muted-foreground">
                  {sousTitre}
                </p>
              )}
            </div>
          </div>
        </header>

        <main
          className={cn(
            'relative z-10 -mt-7 flex-1 px-3 pb-10 lg:mt-0 lg:w-full lg:flex-none lg:p-0',
            large ? 'lg:max-w-120' : 'lg:max-w-104',
          )}
        >
          {/* Le Gardien passe la tête par-dessus la carte, sa bulle à côté. */}
          <div
            className={cn(
              'pointer-events-none absolute right-6 top-0 flex items-start gap-1.5 lg:hidden',
              compact ? '-translate-y-[72px]' : '-translate-y-[84px]',
            )}
          >
            <Bulle
              etat={etat}
              className="mt-3 before:absolute before:top-3 before:-right-1.5 before:size-3 before:rotate-45 before:bg-white"
            />
            <Gardien humeur={etat.humeur} regard={etat.regard} className={compact ? 'size-24' : 'size-28'} />
          </div>
          <div className="relative animate-montee rounded-[28px] bg-card px-5 pt-6 pb-7 shadow-flottant lg:rounded-2xl lg:p-8 lg:shadow-carte">
            {children}
          </div>
          {pied && <div className="mt-8 text-center text-[15px] text-muted-foreground">{pied}</div>}
        </main>
      </div>
    </div>
  )
}
