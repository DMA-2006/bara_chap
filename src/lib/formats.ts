/** Formats d'affichage. Les montants du back sont des entiers en F CFA. */

const FUSEAU = 'Africa/Abidjan'

const fcfa = new Intl.NumberFormat('fr-CI', {
  style: 'currency',
  currency: 'XOF',
  maximumFractionDigits: 0,
})

export function formaterFcfa(montant: number): string {
  return fcfa.format(montant)
}

const dateHeure = new Intl.DateTimeFormat('fr-CI', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: FUSEAU,
})

/** Les dates du back sont en ISO 8601 avec fuseau. */
export function formaterDateHeure(iso: string): string {
  return dateHeure.format(new Date(iso))
}

const heure = new Intl.DateTimeFormat('fr-CI', { timeStyle: 'short', timeZone: FUSEAU })
const jour = new Intl.DateTimeFormat('fr-CI', { weekday: 'long', day: 'numeric', month: 'long', timeZone: FUSEAU })

/** « mardi 15 décembre, 09:00 – 11:00 » ; la date de fin est répétée si elle change. */
export function formaterCreneau(debut: string, fin: string): string {
  const [d, f] = [new Date(debut), new Date(fin)]
  if (jour.format(d) !== jour.format(f)) return `${formaterDateHeure(debut)} – ${formaterDateHeure(fin)}`
  return `${jour.format(d)}, ${heure.format(d)} – ${heure.format(f)}`
}

/** « +2250700000021 » → « 07 00 00 00 21 » ; un numéro d'ailleurs reste tel quel. */
export function formaterTelephone(numero: string): string {
  const local = numero.replace(/\s/g, '').replace(/^(\+|00)225/, '')
  return /^\d{10}$/.test(local) ? local.replace(/(\d{2})(?=\d)/g, '$1 ') : numero
}

const date = new Intl.DateTimeFormat('fr-CI', { dateStyle: 'medium', timeZone: 'UTC' })

/** Une date sans heure (« 2026-11-01 ») : lue en UTC pour ne pas glisser d'un jour. */
export function formaterDate(jourIso: string): string {
  return date.format(new Date(`${jourIso.slice(0, 10)}T00:00:00Z`))
}
