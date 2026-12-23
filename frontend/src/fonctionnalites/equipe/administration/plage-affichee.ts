/** « 31 à 60 » : les lignes de la page affichée, comptées depuis 1. */
import { TAILLE_PAGE } from '@/api/administration'

export function plageAffichee(page: number, nombre: number, taille = TAILLE_PAGE): string {
  if (nombre === 0) return 'Aucune ligne'
  const debut = (page - 1) * taille + 1
  return `${debut} à ${debut + nombre - 1}`
}
