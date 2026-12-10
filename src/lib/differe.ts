import { useEffect, useState } from 'react'

/** La valeur, une fois que la saisie s'est arrêtée `delaiMs` : évite un appel par touche. */
export function useValeurDifferee<T>(valeur: T, delaiMs = 400): T {
  const [differee, setDifferee] = useState(valeur)
  useEffect(() => {
    const minuterie = window.setTimeout(() => setDifferee(valeur), delaiMs)
    return () => window.clearTimeout(minuterie)
  }, [valeur, delaiMs])
  return differee
}
