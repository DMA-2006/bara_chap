import { useEffect, useState } from 'react'

/** L'heure courante, relue chaque minute (« Ouvert maintenant », « Aujourd'hui »). */
export function useMaintenant(intervalleMs = 60_000): Date {
  const [maintenant, setMaintenant] = useState(() => new Date())
  useEffect(() => {
    const minuterie = window.setInterval(() => setMaintenant(new Date()), intervalleMs)
    return () => window.clearInterval(minuterie)
  }, [intervalleMs])
  return maintenant
}
