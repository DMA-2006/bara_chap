import { createFileRoute, redirect } from '@tanstack/react-router'

import { TableauDeBordEquipe } from '@/fonctionnalites/equipe/TableauDeBordEquipe'

/** `pros=1` : la carte affiche aussi les prestataires. `file` : ancien lien, redirigé. */
type RechercheTableau = { pros?: 1; file?: string }

export const Route = createFileRoute('/_connecte/equipe/')({
  validateSearch: (search: Record<string, unknown>): RechercheTableau => ({
    ...(search.pros === 1 || search.pros === '1' || search.pros === true ? { pros: 1 as const } : {}),
    ...(typeof search.file === 'string' ? { file: search.file } : {}),
  }),
  // Les anciens liens « /equipe?file=etude » mènent toujours à la bonne étape de la file.
  beforeLoad: ({ search }) => {
    if (search.file !== undefined) throw redirect({ to: '/equipe/demandes', search: { file: search.file } })
  },
  component: PageTableau,
})

function PageTableau() {
  const { pros } = Route.useSearch()
  return <TableauDeBordEquipe prestataires={pros === 1} />
}
