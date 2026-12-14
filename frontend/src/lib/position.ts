/** Position GPS du téléphone, pour guider le réparateur jusqu'au lieu. */

export interface Position {
  latitude: number
  longitude: number
  /** Rayon d'incertitude, en mètres. */
  precision: number
}

export type ErreurPosition = 'indisponible' | 'refusee' | 'introuvable'

export const MESSAGES_POSITION: Readonly<Record<ErreurPosition, string>> = {
  indisponible: 'Ce téléphone ne donne pas sa position. Indiquez une adresse.',
  refusee: 'Position refusée. Autorisez-la dans les réglages du navigateur, ou indiquez une adresse.',
  introuvable: 'Position introuvable. Activez le GPS, ou indiquez une adresse.',
}

export function lirePosition(): Promise<Position> {
  return new Promise((resoudre, rejeter: (raison: ErreurPosition) => void) => {
    // Hors https (serveur de développement ouvert par l'adresse du réseau local), le navigateur
    // refuse la position sans rien demander : « Autorisez-la » serait trompeur.
    if (!('geolocation' in navigator) || window.isSecureContext === false) {
      rejeter('indisponible')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resoudre({
          // Six décimales : environ 10 cm, bien assez pour trouver une porte.
          latitude: Number(coords.latitude.toFixed(6)),
          longitude: Number(coords.longitude.toFixed(6)),
          precision: Math.round(coords.accuracy),
        }),
      (erreur) => rejeter(erreur.code === erreur.PERMISSION_DENIED ? 'refusee' : 'introuvable'),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    )
  })
}

/** Lien Google Maps, gratuit et sans clé. */
export function lienCarte(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
}
