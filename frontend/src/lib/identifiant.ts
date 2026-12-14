/**
 * Un UUID v4. `crypto.randomUUID` n'existe que dans un contexte sécurisé (https ou localhost) :
 * un téléphone qui ouvre le serveur de développement par l'adresse du réseau local
 * (http://192.168.x.x) ne l'a pas. `getRandomValues`, lui, est disponible partout.
 */
export function nouvelIdentifiant(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const octets = crypto.getRandomValues(new Uint8Array(16))
  octets[6] = (octets[6]! & 0x0f) | 0x40 // version 4
  octets[8] = (octets[8]! & 0x3f) | 0x80 // variante RFC 4122
  const hex = [...octets].map((o) => o.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
