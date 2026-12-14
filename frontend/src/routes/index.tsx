import { createFileRoute } from '@tanstack/react-router'

import { PageAccueil } from '@/fonctionnalites/accueil/PageAccueil'

/** Page d'accueil publique : la première page de tout visiteur, connecté ou non. */
export const Route = createFileRoute('/')({
  component: PageAccueil,
})
