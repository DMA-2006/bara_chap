/**
 * Note vocale avec le micro du téléphone (MediaRecorder).
 *
 * Chrome Android enregistre en WebM/Opus, Safari iOS en MP4/AAC : le back accepte les deux.
 * Il refuse au-delà de 2 Mo ; en Opus, deux minutes en font bien moins.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export const DUREE_MAX_SECONDES = 120
export const TAILLE_MAX_VOCAL = 2 * 1024 * 1024

const FORMATS = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']

export type EtatEnregistreur = 'pret' | 'enregistrement' | 'refuse' | 'indisponible' | 'trop_long'

function formatSupporte(): string | undefined {
  return FORMATS.find((format) => MediaRecorder.isTypeSupported(format))
}

export function enregistrementPossible(): boolean {
  return typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
}

export function useEnregistreur(surTermine: (note: Blob) => void) {
  const [etat, setEtat] = useState<EtatEnregistreur>(() => (enregistrementPossible() ? 'pret' : 'indisponible'))
  const [secondes, setSecondes] = useState(0)
  const enregistreur = useRef<MediaRecorder | null>(null)
  const minuterie = useRef<number | undefined>(undefined)
  const rappel = useRef(surTermine)
  useEffect(() => {
    rappel.current = surTermine
  }, [surTermine])

  const arreter = useCallback(() => {
    window.clearInterval(minuterie.current)
    if (enregistreur.current?.state === 'recording') enregistreur.current.stop()
  }, [])

  const demarrer = useCallback(async () => {
    let flux: MediaStream
    try {
      flux = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setEtat('refuse')
      return
    }
    const format = formatSupporte()
    const recepteur = new MediaRecorder(flux, format ? { mimeType: format } : undefined)
    const morceaux: Blob[] = []
    recepteur.ondataavailable = (evenement) => {
      if (evenement.data.size > 0) morceaux.push(evenement.data)
    }
    recepteur.onstop = () => {
      // Libère le micro : l'indicateur d'enregistrement du téléphone s'éteint.
      for (const piste of flux.getTracks()) piste.stop()
      const note = new Blob(morceaux, { type: recepteur.mimeType || format || 'audio/webm' })
      if (note.size > TAILLE_MAX_VOCAL) {
        setEtat('trop_long')
        return
      }
      setEtat('pret')
      if (note.size > 0) rappel.current(note)
    }
    enregistreur.current = recepteur
    recepteur.start()
    setSecondes(0)
    setEtat('enregistrement')
    const debut = Date.now()
    minuterie.current = window.setInterval(() => {
      const ecoulees = Math.floor((Date.now() - debut) / 1000)
      setSecondes(ecoulees)
      if (ecoulees >= DUREE_MAX_SECONDES) arreter()
    }, 250)
  }, [arreter])

  // Quitter l'écran en plein enregistrement coupe le micro.
  useEffect(() => arreter, [arreter])

  return { etat, secondes, demarrer, arreter }
}
