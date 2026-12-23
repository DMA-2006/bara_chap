/** Liens de contact d'un prestataire : appel et WhatsApp, à partir de son numéro public. */

/**
 * Le numéro au format international sans « + » (« 2250700000021 »), ou null s'il n'est pas
 * reconnu. Accepte « +225 07 00 00 00 21 », « 00225… », « 07 00 00 00 21 ».
 */
export function numeroInternational(numero: string): string | null {
  const chiffres = numero
    .replace(/[\s.\-()]/g, '')
    .replace(/^\+/, '')
    .replace(/^00/, '')
  if (!/^\d+$/.test(chiffres)) return null
  if (/^225\d{10}$/.test(chiffres)) return chiffres
  if (/^\d{10}$/.test(chiffres)) return `225${chiffres}`
  return null
}

export function lienAppel(numero: string): string | null {
  const international = numeroInternational(numero)
  return international ? `tel:+${international}` : null
}

/** https://wa.me/225… avec un premier message déjà écrit. */
export function lienWhatsApp(numero: string, message?: string): string | null {
  const international = numeroInternational(numero)
  if (!international) return null
  return `https://wa.me/${international}${message ? `?text=${encodeURIComponent(message)}` : ''}`
}
