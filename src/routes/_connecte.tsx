import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, Outlet, redirect, useRouter } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'

import { espaceDuRole, requeteMoi } from '@/api/moi'
import { Logo } from '@/composants/Logo'
import type { Role } from '@/api/types'
import { Bouton } from '@/composants/ui/bouton'
import { deconnecter } from '@/lib/deconnexion'
import { useEnvois } from '@/lib/reseau'
import { jetonCourant } from '@/lib/session'
import { cn } from '@/lib/utils'

const ESPACES: Readonly<Record<Role, string>> = {
  client: 'Espace client',
  reparateur: 'Espace réparateur',
  operateur: 'Opérations',
  admin: 'Administration',
}

/** L'équipe travaille sur ordinateur, sur deux colonnes ; les autres sur téléphone. */
const largeur = (role: Role | undefined) => (role === 'operateur' || role === 'admin' ? 'max-w-6xl' : 'max-w-3xl')

/** Mise en page des écrans réservés aux comptes connectés. */
export const Route = createFileRoute('/_connecte')({
  beforeLoad: async ({ context }) => {
    if (!jetonCourant()) throw redirect({ to: '/connexion' })
    const moi = await context.clientRequetes.ensureQueryData(requeteMoi)
    return { moi }
  },
  component: MiseEnPage,
})

function MiseEnPage() {
  const router = useRouter()
  const { data: moi } = useQuery(requeteMoi)
  const enAttente = useEnvois().filter((envoi) => envoi.etat === 'en_attente').length

  const quitter = async () => {
    if (
      enAttente > 0 &&
      !window.confirm(`${enAttente} envoi(s) n'ont pas encore abouti et seront perdus. Se déconnecter quand même ?`)
    ) {
      return
    }
    await deconnecter()
    await router.navigate({ to: '/' })
  }

  const role = moi?.utilisateur.role
  return (
    <div className="min-h-dvh bg-creme pb-16">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className={cn('mx-auto flex items-center gap-3 px-4 py-2.5', largeur(role))}>
          <Link to={role ? espaceDuRole(role) : '/'} aria-label="Accueil de mon espace">
            <Logo />
          </Link>
          {role && (
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary sm:inline">
              {ESPACES[role]}
            </span>
          )}
          <span className="ml-auto hidden truncate text-sm text-muted-foreground md:inline">
            {moi?.utilisateur.nom}
          </span>
          <Bouton variante="contour" taille="petite" className="ml-auto md:ml-0" onClick={() => void quitter()}>
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">Se déconnecter</span>
            <span className="sr-only sm:hidden">Se déconnecter</span>
          </Bouton>
        </div>
      </header>
      <main className={cn('mx-auto px-4 py-6', largeur(role))}>
        <Outlet />
      </main>
    </div>
  )
}
