import { createFileRoute, Link, redirect, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { espaceDuRole, requeteMoi } from '@/api/moi'
import { LogoComplet } from '@/composants/Logo'
import { FormulaireConnexion, type Profil } from '@/fonctionnalites/connexion/FormulaireConnexion'
import { jetonCourant } from '@/lib/session'

export const Route = createFileRoute('/connexion')({
  validateSearch: (search: Record<string, unknown>): { profil?: Profil } =>
    search.profil === 'reparateur' ? { profil: 'reparateur' } : {},
  beforeLoad: async ({ context }) => {
    // Déjà connecté : directement dans son espace.
    if (!jetonCourant()) return
    const moi = await context.clientRequetes.ensureQueryData(requeteMoi)
    throw redirect({ to: espaceDuRole(moi.utilisateur.role) })
  },
  component: PageConnexion,
})

function PageConnexion() {
  const router = useRouter()
  const { clientRequetes } = Route.useRouteContext()
  const { profil } = Route.useSearch()

  const surConnexion = async () => {
    // Rien du compte précédent ne doit rester affiché.
    clientRequetes.clear()
    const moi = await clientRequetes.fetchQuery(requeteMoi)
    await router.navigate({ to: espaceDuRole(moi.utilisateur.role) })
  }

  return (
    <div className="flex min-h-dvh flex-col bg-creme">
      <div className="mx-auto w-full max-w-md px-4 pt-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Accueil
        </Link>
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8">
        <header className="space-y-3 text-center">
          <Link to="/" aria-label="Retour à l'accueil" className="inline-block">
            <LogoComplet className="mx-auto h-36 w-auto" />
          </Link>
          <div>
            <h1 className="text-xl font-bold">{profil === 'reparateur' ? 'Espace réparateur' : 'Bienvenue'}</h1>
            <p className="text-sm text-muted-foreground">
              {profil === 'reparateur'
                ? 'Rejoignez le réseau BARA’CHAP à Abidjan.'
                : 'Connexion ou inscription, avec un code reçu par e-mail.'}
            </p>
          </div>
        </header>
        <div className="rounded-3xl border bg-background p-6 shadow-sm">
          <FormulaireConnexion onConnecte={surConnexion} profil={profil} />
        </div>
        <p className="text-center text-xs text-muted-foreground">
          Pas de mot de passe : un code à 6 chiffres vous est envoyé à chaque connexion.
        </p>
      </main>
    </div>
  )
}
