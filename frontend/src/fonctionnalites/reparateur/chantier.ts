/** État d'une mission tel que l'affiche le téléphone, gestes encore dans la file compris. */
import type { EtatMission, Mission, PhaseChantier } from '@/api/reparateur'
import type { Envoi } from '@/lib/file-envoi'

/** Ce que voit le réparateur, gestes encore dans la file compris. */
export function etatAffiche(mission: Mission, envois: Envoi[]): EtatMission {
  const enFile = (etape: string) => envois.some((e) => e.etat === 'en_attente' && e.chemin.endsWith(`/${etape}`))
  if ((mission.etat === 'affectee' || mission.etat === 'en_cours') && enFile('terminer')) return 'preuves_envoyees'
  if (mission.etat === 'affectee' && enFile('demarrer')) return 'en_cours'
  return mission.etat
}

export function photosEnFile(envois: Envoi[], phase: PhaseChantier): number {
  return envois.filter(
    (e) => e.etat === 'en_attente' && e.corps.type === 'formulaire' && e.corps.champs.phase === phase,
  ).length
}
