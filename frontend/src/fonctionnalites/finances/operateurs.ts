/** Le réseau d'un numéro mobile ivoirien (plan à 10 chiffres) : 07 Orange, 05 MTN, 01 Moov. */
import type { Schema } from '@/api/types'

const PREFIXES: Readonly<Record<string, Schema<'Moyen'>>> = {
  '07': 'orange_money',
  '05': 'mtn_money',
  '01': 'moov_money',
}

export function operateurProbable(numero: string | null | undefined): Schema<'Moyen'> | null {
  const local = (numero ?? '').replace(/\s/g, '').replace(/^(\+|00)225/, '')
  if (!/^\d{10}$/.test(local)) return null
  return PREFIXES[local.slice(0, 2)] ?? null
}
