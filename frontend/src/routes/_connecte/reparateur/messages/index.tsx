import { createFileRoute } from '@tanstack/react-router'

import { MesMessages } from '@/fonctionnalites/reparateur/MesMessages'

export const Route = createFileRoute('/_connecte/reparateur/messages/')({
  component: MesMessages,
})
