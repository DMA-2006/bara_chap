import { useEffect, useState } from 'react'

/** Adresse locale (blob:) pour afficher un fichier, libérée quand il n'est plus affiché. */
export function useAdresseLocale(fichier: Blob | undefined): string | undefined {
  const [adresse, setAdresse] = useState<string>()
  useEffect(() => {
    const locale = fichier ? URL.createObjectURL(fichier) : undefined
    // L'adresse blob: est une ressource externe à créer et libérer par paire : la créer
    // pendant le rendu la perdrait (StrictMode, rendus abandonnés). D'où l'état mis à jour ici.
    // oxlint-disable-next-line react/set-state-in-effect
    setAdresse(locale)
    return () => {
      if (locale) URL.revokeObjectURL(locale)
    }
  }, [fichier])
  return adresse
}
