import { createFileRoute } from '@tanstack/react-router'

import { ModifierProfil } from '@/fonctionnalites/compte/ModifierProfil'

/** Modifier son nom et son téléphone. */
export const Route = createFileRoute('/_connecte/compte/profil')({
  component: ModifierProfil,
})
