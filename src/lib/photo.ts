/**
 * Réduit une photo avant l'envoi : sur un réseau mobile lent, 5 Mo prennent trop de temps.
 * Le back la réécrit de toute façon en JPEG sous 300 Ko, sans métadonnées.
 */
export async function compresserPhoto(fichier: File): Promise<File> {
  // Chargée à la demande : la bibliothèque n'alourdit pas le premier écran.
  const { default: compresser } = await import('browser-image-compression')
  return compresser(fichier, {
    maxSizeMB: 1,
    maxWidthOrHeight: 1600,
    fileType: 'image/jpeg',
    initialQuality: 0.8,
    // Son worker se charge depuis un CDN : refusé par la CSP et impossible hors ligne.
    useWebWorker: false,
  })
}
