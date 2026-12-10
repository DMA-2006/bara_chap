import { createFileRoute } from '@tanstack/react-router'

import { ListeDemandes } from '@/fonctionnalites/demandes/ListeDemandes'

export const Route = createFileRoute('/_connecte/client/')({
  component: ListeDemandes,
})
