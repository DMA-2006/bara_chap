/** Le pied de page compact de l'accueil : la marque et les liens utiles. */
import { Link } from '@tanstack/react-router'

import { MarqueLogo } from '@/composants/Logo'
import { COURRIEL_CONTACT } from '@/fonctionnalites/guidage/contenu'

import { useCibles } from './cibles'

// Calculée au chargement : l'année ne change pas pendant une visite.
const ANNEE = new Date().getFullYear()
const LIEN =
  'inline-flex min-h-11 items-center text-[14px] font-semibold text-muted-foreground transition-colors hover:text-foreground'

export function PiedDePage() {
  const { espace, services } = useCibles()
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pt-2 pb-10 sm:px-6">
      <div className="flex flex-col gap-3 border-t pt-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <MarqueLogo className="size-11" />
          <div className="leading-tight">
            <p className="text-[15px] font-extrabold tracking-tight">BARA’CHAP</p>
            <p className="text-[13px] text-muted-foreground">Réparation et services · Côte d’Ivoire</p>
          </div>
        </div>
        <nav aria-label="Liens utiles" className="flex flex-wrap items-center gap-x-5">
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
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 text-[13px] text-muted-foreground">
        <span>© {ANNEE} BARA’CHAP</span>
        <a
          href={`mailto:${COURRIEL_CONTACT}`}
          className="font-semibold underline-offset-4 hover:text-foreground hover:underline"
        >
          {COURRIEL_CONTACT}
        </a>
      </p>
    </footer>
  )
}
