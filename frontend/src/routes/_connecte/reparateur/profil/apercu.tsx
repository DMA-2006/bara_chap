import { createFileRoute } from '@tanstack/react-router'

import { ApercuProfil } from '@/fonctionnalites/reparateur/ApercuProfil'

export const Route = createFileRoute('/_connecte/reparateur/profil/apercu')({
  component: ApercuProfil,
})
