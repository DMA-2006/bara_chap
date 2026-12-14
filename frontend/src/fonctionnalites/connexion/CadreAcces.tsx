/** Mise en page commune aux pages Connexion, Inscription et Mot de passe oublié. */
import { Link } from '@tanstack/react-router'
import { ArrowLeft, BadgeCheck, Clock, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

import { Logo, LogoComplet } from '@/composants/Logo'

const ARGUMENTS = [
  { Icone: BadgeCheck, texte: 'Des réparateurs vérifiés : identité, références, contrat.' },
  { Icone: ShieldCheck, texte: 'Un prix annoncé avant les travaux, et une garantie après.' },
  { Icone: Clock, texte: 'Un suivi clair, de la demande à la facture.' },
]

export function CadreAcces({
  titre,
  sousTitre,
  children,
  pied,
}: {
  titre: string
  sousTitre: string
  children: ReactNode
  /** Sous la carte : lien vers l'autre page d'accès. */
  pied?: ReactNode
}) {
  return (
    <div className="grid min-h-dvh bg-creme lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-2 text-sm text-primary-foreground/80 hover:text-primary-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden /> Retour à l’accueil
        </Link>
        <div className="space-y-8">
          <div className="w-fit rounded-3xl bg-creme p-6">
            <LogoComplet className="h-44 w-auto" />
          </div>
          <p className="max-w-md text-3xl font-bold leading-tight">Vos pannes réglées par des pros, au juste prix.</p>
          <ul className="max-w-md space-y-4">
            {ARGUMENTS.map(({ Icone, texte }) => (
              <li key={texte} className="flex items-start gap-3 text-primary-foreground/90">
                <Icone className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span>{texte}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-primary-foreground/70">Grand Abidjan · plomberie, électricité, climatisation</p>
      </aside>

      <div className="flex flex-col">
        <header className="flex items-center justify-between px-5 py-4 lg:hidden">
          <Link to="/" aria-label="Accueil BARA’CHAP">
            <Logo />
          </Link>
          <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> Accueil
          </Link>
        </header>
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-10 pt-2 lg:py-12">
          <div className="mb-6 space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">{titre}</h1>
            <p className="text-muted-foreground">{sousTitre}</p>
          </div>
          <div className="rounded-3xl border bg-background p-6 shadow-sm">{children}</div>
          {pied && <div className="mt-6 text-center text-sm text-muted-foreground">{pied}</div>}
        </main>
      </div>
    </div>
  )
}
