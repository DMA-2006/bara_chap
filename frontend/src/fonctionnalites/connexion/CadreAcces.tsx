/**
 * Mise en page commune aux pages Connexion, Inscription et Mot de passe oublié (v5).
 * Au téléphone : un en-tête chaleureux en dégradé `bg-marque` (la mascotte qui flotte, le grand
 * titre en blanc), puis une carte blanche qui remonte sur l'en-tête avec le formulaire.
 * Sur ordinateur : le dégradé passe dans un panneau à gauche (mascotte, trois promesses), le
 * formulaire reste à droite sur le fond clair. Un seul grand bloc en dégradé par écran.
 */
import { CaretLeft, ChatsCircle, LockKey, SealCheck } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import mascotte from '@/assets/logo-mascotte.png'
import { Logo } from '@/composants/Logo'
import { TuileIcone } from '@/composants/TuileIcone'
import { cn } from '@/lib/utils'

const PROMESSES = [
  { icone: SealCheck, teinte: 'vert', titre: 'Des pros vérifiés' },
  { icone: ChatsCircle, teinte: 'bleu', titre: 'Le prix avant les travaux' },
  { icone: LockKey, teinte: 'jaune', titre: 'Votre code secret protège tout' },
] as const

/** La mascotte dans un rond blanc, qui flotte doucement. */
function Mascotte({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full bg-white shadow-[0_12px_30px_-10px_rgb(120_10_10/0.55)]',
        className,
      )}
    >
      <img src={mascotte} alt="" className="size-[82%] animate-flotte object-contain" />
    </span>
  )
}

function PanneauMarque() {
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
        <Mascotte className="size-28" />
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
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <PanneauMarque />

      <div className="flex min-h-dvh flex-col lg:items-center lg:justify-center lg:px-12 lg:py-16">
        <header
          className={cn(
            'pt-sur relative overflow-hidden rounded-b-[32px] bg-marque px-5 text-white',
            'lg:w-full lg:rounded-none lg:bg-transparent lg:bg-none lg:p-0 lg:text-foreground',
            large ? 'lg:max-w-120' : 'lg:max-w-104',
            compact ? 'pb-12' : 'pb-14',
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
            <Mascotte className={cn('lg:hidden', compact ? 'size-16' : 'size-20')} />
          </div>
        </header>

        <main
          className={cn(
            'relative z-10 -mt-7 flex-1 px-3 pb-10 lg:mt-0 lg:w-full lg:flex-none lg:p-0',
            large ? 'lg:max-w-120' : 'lg:max-w-104',
          )}
        >
          <div className="animate-montee rounded-[28px] bg-card px-5 pt-6 pb-7 shadow-flottant lg:rounded-2xl lg:p-8 lg:shadow-carte">
            {children}
          </div>
          {pied && <div className="mt-8 text-center text-[15px] text-muted-foreground">{pied}</div>}
        </main>
      </div>
    </div>
  )
}
