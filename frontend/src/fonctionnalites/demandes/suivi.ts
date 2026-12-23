import type { Demande, Statut } from '@/api/demandes'
import type { Envoi } from '@/lib/file-envoi'
import { useEnvois } from '@/lib/reseau'

const TERMINEES: ReadonlySet<Statut> = new Set(['CLOTUREE', 'ANNULEE'])

export const estEnCours = (demande: Demande) => !TERMINEES.has(demande.statut)

/** Les demandes gardées sur le téléphone, et le nombre de fichiers joints à chacune. */
export function useEnvoisDemandes() {
  const envois = useEnvois()
  const enAttente = envois.filter((envoi) => envoi.nature === 'demande')
  const fichiersDe = (envoi: Envoi) => envois.filter((e) => e.parent === envoi.cle_envoi && e.nature === 'piece').length
  return { enAttente, fichiersDe }
}
