import { createFileRoute, Link, Outlet, useLocation } from '@tanstack/react-router'

import { cn } from '@/lib/utils'

import { exigerRole } from '@/lib/roles'

/** Espace équipe : opérateurs et administrateurs. */
export const Route = createFileRoute('/_connecte/equipe')({
  beforeLoad: ({ context }) => exigerRole(context.moi.utilisateur.role, ['operateur', 'admin']),
  component: EspaceEquipe,
})

const classeRubrique = (active: boolean) =>
  cn(
    'rounded-md px-3 py-1.5 text-sm',
    active
      ? 'bg-background font-medium text-foreground shadow-sm'
      : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
  )

function EspaceEquipe() {
  // « /equipe » englobe toutes les pages : la rubrique se lit dans le chemin.
  const reseau = useLocation({ select: (l) => l.pathname.startsWith('/equipe/reparateurs') })
  return (
    <div className="space-y-6">
      <nav aria-label="Rubriques" className="inline-flex gap-1 rounded-lg bg-muted p-1">
        <Link to="/equipe" className={classeRubrique(!reseau)} aria-current={reseau ? undefined : 'page'}>
          Demandes
        </Link>
        <Link to="/equipe/reparateurs" className={classeRubrique(reseau)} aria-current={reseau ? 'page' : undefined}>
          Réparateurs
        </Link>
      </nav>
      <Outlet />
    </div>
  )
}
