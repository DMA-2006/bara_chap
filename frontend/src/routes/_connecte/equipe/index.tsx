import { createFileRoute } from '@tanstack/react-router'

import { FileDeTravail } from '@/fonctionnalites/equipe/FileDeTravail'

export const Route = createFileRoute('/_connecte/equipe/')({
  validateSearch: (search: Record<string, unknown>): { file?: string } =>
    typeof search.file === 'string' ? { file: search.file } : {},
  component: PageFile,
})

function PageFile() {
  const { file = 'nouvelles' } = Route.useSearch()
  return <FileDeTravail file={file} />
}
