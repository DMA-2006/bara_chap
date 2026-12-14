/** Le pied de page compact de l'accueil : marque, installation de l'application, liens utiles. */
import { CheckCircle, DownloadSimple } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'

import { MarqueLogo } from '@/composants/Logo'
import { cn } from '@/lib/utils'

import { useCibles } from './cibles'
import { proposerInstallation, useInstallation } from './installation'

// Calculée au chargement : l'année ne change pas pendant une visite.
const ANNEE = new Date().getFullYear()
const LIEN =
  'inline-flex min-h-11 items-center text-[14px] font-semibold text-muted-foreground transition-colors hover:text-foreground'
const BADGE = 'inline-flex min-h-12 items-center gap-3 rounded-2xl bg-card px-4 py-2 text-left shadow-carte'

function Installer() {
  const etat = useInstallation()
  if (etat === 'installee') {
    return (
      <p className={BADGE}>
        <CheckCircle weight="fill" className="size-5 text-succes" aria-hidden />
        <span className="text-sm font-semibold">Application installée</span>
      </p>
    )
  }
  const contenu = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#1C1C1E] text-white">
        <DownloadSimple weight="bold" className="size-[18px]" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold">Installer l’application</span>
        <span className="block text-[12px] text-muted-foreground">
          {etat === 'proposable'
            ? 'Gratuit · sur votre écran d’accueil'
            : 'Menu du navigateur → « Ajouter à l’écran d’accueil »'}
        </span>
      </span>
    </>
  )
  if (etat === 'proposable') {
    return (
      <button
        type="button"
        onClick={() => void proposerInstallation()}
        className={cn(
          BADGE,
          'transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        )}
      >
        {contenu}
      </button>
    )
  }
  return <p className={BADGE}>{contenu}</p>
}

export function PiedDePage() {
  const { espace, services } = useCibles()
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pt-2 pb-10 sm:px-6">
      <div className="flex flex-col gap-5 border-t pt-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <MarqueLogo className="size-11" />
          <div className="leading-tight">
            <p className="text-[15px] font-extrabold tracking-tight">BARA’CHAP</p>
            <p className="text-[13px] text-muted-foreground">Réparation et services · Côte d’Ivoire</p>
          </div>
        </div>
        <Installer />
      </div>
      <nav aria-label="Liens utiles" className="mt-4 flex flex-wrap items-center gap-x-5">
        {espace ? (
          <Link {...espace} className={LIEN}>
            Mon espace
          </Link>
        ) : (
          <>
            <Link to="/connexion" className={LIEN}>
              Se connecter
            </Link>
            <Link to="/inscription" className={LIEN}>
              Créer un compte
            </Link>
            <Link {...services} className={LIEN}>
              Proposer mes services
            </Link>
          </>
        )}
      </nav>
      <p className="mt-3 text-[13px] text-muted-foreground">© {ANNEE} BARA’CHAP</p>
    </footer>
  )
}
