/**
 * Le petit « blip » du radar, synthétisé dans le navigateur (aucun fichier). Coupé par défaut ;
 * le choix est gardé dans le téléphone. La vibration, elle, est brève et sans réglage.
 */
const CLE = 'barachap:radar:son'

export function sonActif(): boolean {
  try {
    return localStorage.getItem(CLE) === '1'
  } catch {
    return false
  }
}

export function reglerSon(actif: boolean) {
  try {
    localStorage.setItem(CLE, actif ? '1' : '0')
  } catch {
    // Stockage refusé : le réglage ne vaut que pour cet écran.
  }
}

let contexte: AudioContext | null = null

export function blip() {
  try {
    contexte ??= new AudioContext()
    const debut = contexte.currentTime
    const oscillateur = contexte.createOscillator()
    const volume = contexte.createGain()
    oscillateur.frequency.setValueAtTime(880, debut)
    oscillateur.frequency.exponentialRampToValueAtTime(1320, debut + 0.07)
    volume.gain.setValueAtTime(0.08, debut)
    volume.gain.exponentialRampToValueAtTime(0.001, debut + 0.16)
    oscillateur.connect(volume).connect(contexte.destination)
    oscillateur.start(debut)
    oscillateur.stop(debut + 0.17)
  } catch {
    // Pas de son sur cet appareil : le radar reste visuel.
  }
}

export const vibrer = () => {
  if ('vibrate' in navigator) navigator.vibrate(18)
}
