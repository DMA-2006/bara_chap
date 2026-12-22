/** Ranger une liste par jour, comme une messagerie : « Aujourd’hui », « Hier », puis la date. */

/** Le jour (AAAA-MM-JJ) d'un instant, à l'heure d'Abidjan (UTC toute l'année). */
const jour = (instant: Date) => instant.toISOString().slice(0, 10)

export function titreDuJour(iso: string, maintenant: Date = new Date()): string {
  const cible = jour(new Date(iso))
  if (cible === jour(maintenant)) return 'Aujourd’hui'
  if (cible === jour(new Date(maintenant.getTime() - 86_400_000))) return 'Hier'
  const date = new Date(`${cible}T12:00:00Z`)
  const memeAnnee = date.getUTCFullYear() === maintenant.getUTCFullYear()
  const texte = date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(memeAnnee ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  })
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

export function grouperParJour<T>(
  elements: readonly T[],
  dateDe: (element: T) => string,
  maintenant: Date = new Date(),
): { cle: string; titre: string; elements: T[] }[] {
  const groupes: { cle: string; titre: string; elements: T[] }[] = []
  for (const element of elements) {
    const cle = jour(new Date(dateDe(element)))
    const dernier = groupes.at(-1)
    if (dernier?.cle === cle) dernier.elements.push(element)
    else groupes.push({ cle, titre: titreDuJour(dateDe(element), maintenant), elements: [element] })
  }
  return groupes
}

/** « 12:03 », à l'heure d'Abidjan. */
export function heure(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
}
