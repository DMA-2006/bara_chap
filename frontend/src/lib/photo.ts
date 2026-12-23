/**
 * Réduit une photo avant l'envoi : sur un réseau mobile lent, 5 Mo prennent trop de temps.
 * Le back la réécrit de toute façon en JPEG sans métadonnées : sous 300 Ko, ou plus nette
 * (`nette`) dans un fil de messages, où on la regarde en grand.
 */
export async function compresserPhoto(fichier: File, { nette = false }: { nette?: boolean } = {}): Promise<File> {
  // Chargée à la demande : la bibliothèque n'alourdit pas le premier écran.
  const { default: compresser } = await import('browser-image-compression')
  return compresser(fichier, {
    maxSizeMB: nette ? 2.5 : 1,
    maxWidthOrHeight: nette ? 2560 : 1600,
    fileType: 'image/jpeg',
    initialQuality: nette ? 0.9 : 0.8,
    // Son worker se charge depuis un CDN : refusé par la CSP et impossible hors ligne.
    useWebWorker: false,
  })
}
