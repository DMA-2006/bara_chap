import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { type Metier, METIERS } from '@/api/demandes'
import { FormulaireDemande } from '@/fonctionnalites/demandes/FormulaireDemande'

export const Route = createFileRoute('/_connecte/client/demandes/nouvelle')({
  // ?categorie=plomberie : le métier choisi sur la page d'accueil.
  validateSearch: (search: Record<string, unknown>): { categorie?: Metier } =>
    typeof search.categorie === 'string' && search.categorie in METIERS
      ? { categorie: search.categorie as Metier }
      : {},
  component: PageNouvelleDemande,
})

function PageNouvelleDemande() {
  const { moi } = Route.useRouteContext()
  const router = useRouter()
  const { categorie } = Route.useSearch()
  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/client"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden /> Mes demandes
        </Link>
        <h1 className="text-xl font-semibold">Nouvelle demande</h1>
      </header>
      <FormulaireDemande
        moi={moi}
        categorieInitiale={categorie}
        surEnvoyee={() => void router.navigate({ to: '/client' })}
      />
    </section>
  )
}
