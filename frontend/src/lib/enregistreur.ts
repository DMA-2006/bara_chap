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
  // Annulé : on coupe le micro sans rien garder.
  const jete = useRef(false)
  // Pour dessiner l'onde pendant l'enregistrement.
  const analyseur = useRef<{ contexte: AudioContext; noeud: AnalyserNode; tampon: Float32Array<ArrayBuffer> } | null>(
    null,
  )
  const rappel = useRef(surTermine)
  useEffect(() => {
    rappel.current = surTermine
  }, [surTermine])

  const arreter = useCallback(() => {
    window.clearInterval(minuterie.current)
    if (enregistreur.current?.state === 'recording') enregistreur.current.stop()
    void analyseur.current?.contexte.close().catch(() => undefined)
    analyseur.current = null
  }, [])

  const annuler = useCallback(() => {
    jete.current = true
    arreter()
  }, [arreter])

  /** Le volume du micro en ce moment, de 0 à 1 (0 si l'onde n'est pas disponible). */
  const niveau = useCallback((): number => {
    const a = analyseur.current
    if (!a) return 0
    a.noeud.getFloatTimeDomainData(a.tampon)
    let somme = 0
    for (const v of a.tampon) somme += v * v
    // La voix dépasse rarement 0,3 en RMS : on l'étire pour remplir la hauteur.
    return Math.min(1, Math.sqrt(somme / a.tampon.length) * 4)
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
      if (jete.current) {
        setEtat('pret')
        return
      }
      const note = new Blob(morceaux, { type: recepteur.mimeType || format || 'audio/webm' })
      if (note.size > TAILLE_MAX_VOCAL) {
        setEtat('trop_long')
        return
      }
      setEtat('pret')
      if (note.size > 0) rappel.current(note)
    }
    enregistreur.current = recepteur
    jete.current = false
    analyseur.current = brancherAnalyseur(flux)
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

  return { etat, secondes, demarrer, arreter, annuler, niveau }
}

function brancherAnalyseur(flux: MediaStream) {
  if (typeof AudioContext === 'undefined') return null
  try {
    const contexte = new AudioContext()
    const noeud = contexte.createAnalyser()
    noeud.fftSize = 1024
    contexte.createMediaStreamSource(flux).connect(noeud)
    return { contexte, noeud, tampon: new Float32Array(noeud.fftSize) }
  } catch {
    return null
  }
}
