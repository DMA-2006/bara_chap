/**
 * Les étapes du formulaire « Exposer un besoin » : une question par écran, numérotée (1/5…).
 * Chaque étape dit quels champs elle valide avant de passer à la suivante.
 */
import type { Teinte } from '@/composants/teintes'

export type CleEtape = 'service' | 'besoin' | 'lieu' | 'urgence' | 'recap'

/** Les champs du formulaire, par leur nom react-hook-form. */
export type ChampDemande = 'categorie' | 'description' | 'commune' | 'avecLieu' | 'lieu' | 'urgence'

export const ETAPES_FORMULAIRE: readonly { cle: CleEtape; titre: string; teinte: Teinte; champs: ChampDemande[] }[] = [
  { cle: 'service', titre: 'Quel service ?', teinte: 'rouge', champs: ['categorie'] },
  { cle: 'besoin', titre: 'Décrivez le besoin', teinte: 'violet', champs: ['description'] },
  { cle: 'lieu', titre: 'Où ?', teinte: 'bleu', champs: ['commune', 'avecLieu', 'lieu'] },
  { cle: 'urgence', titre: 'C’est urgent ?', teinte: 'orange', champs: ['urgence'] },
  { cle: 'recap', titre: 'On vérifie ?', teinte: 'vert', champs: [] },
]

export const DERNIERE_ETAPE = ETAPES_FORMULAIRE.length - 1

/**
 * La première étape qui contient un champ en erreur (le nom d'erreur peut être imbriqué :
 * « lieu.quartier » appartient à « lieu ») ; null si aucune.
 */
export function etapeDeLErreur(champsEnErreur: readonly string[]): number | null {
  const racines = new Set(champsEnErreur.map((c) => c.split('.')[0]))
  const rang = ETAPES_FORMULAIRE.findIndex((e) => e.champs.some((c) => racines.has(c)))
  return rang < 0 ? null : rang
}
