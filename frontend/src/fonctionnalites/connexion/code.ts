/** Les codes à 6 chiffres envoyés par e-mail (POST /auth/code). */
import { useMutation } from '@tanstack/react-query'
import { z } from 'zod'

import { api, exiger } from '@/api/client'

export const champCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, { error: 'Le code a 6 chiffres' })

export function useEnvoiCode() {
  return useMutation({
    mutationFn: (email: string) => exiger(api.POST('/api/v1/auth/code', { body: { email } })),
  })
}
