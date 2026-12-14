import { createFileRoute } from '@tanstack/react-router'

import { CodeSecret } from '@/fonctionnalites/compte/CodeSecret'

/** Définir ou changer son code secret à 4 chiffres. */
export const Route = createFileRoute('/_connecte/compte/code-secret')({
  component: CodeSecret,
})
