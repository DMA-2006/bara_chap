import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { requeteMoi } from '@/api/moi'
import { EditionProfil } from '@/fonctionnalites/reparateur/EditionProfil'

export const Route = createFileRoute('/_connecte/reparateur/profil/')({
  component: PageProfil,
})

function PageProfil() {
  const { moi: initial } = Route.useRouteContext()
  const { data: moi = initial } = useQuery(requeteMoi)
  return <EditionProfil moi={moi} />
}
