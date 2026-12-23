/**
 * Créneaux d'intervention, saisis à l'heure d'Abidjan.
 *
 * Abidjan est à UTC+0 toute l'année : une date et une heure locales s'écrivent telles quelles
 * en UTC, quel que soit le fuseau du poste qui les saisit.
 */
export interface SaisieCreneau {
  /** AAAA-MM-JJ */
  jour: string
  /** HH:MM */
  heure: string
  dureeHeures: number
}

export const DUREES: readonly { heures: number; libelle: string }[] = [
  { heures: 1, libelle: '1 h' },
  { heures: 2, libelle: '2 h' },
  { heures: 3, libelle: '3 h' },
  { heures: 4, libelle: 'Demi-journée' },
  { heures: 8, libelle: 'Journée' },
]

export function versCreneau({ jour, heure, dureeHeures }: SaisieCreneau): {
  creneau_debut: string
  creneau_fin: string
} {
  const debut = new Date(`${jour}T${heure}:00Z`)
  const fin = new Date(debut.getTime() + dureeHeures * 3_600_000)
  return { creneau_debut: debut.toISOString(), creneau_fin: fin.toISOString() }
}

/** Le lendemain à 9 h, pour 2 h : la proposition la plus courante. */
export function creneauParDefaut(maintenant: Date = new Date()): SaisieCreneau {
  const demain = new Date(maintenant.getTime() + 86_400_000)
  return { jour: demain.toISOString().slice(0, 10), heure: '09:00', dureeHeures: 2 }
}

/** Relit un créneau existant pour le modifier. */
export function depuisCreneau(debut: string, fin: string): SaisieCreneau {
  const d = new Date(debut)
  const heures = Math.max(1, Math.round((new Date(fin).getTime() - d.getTime()) / 3_600_000))
  return { jour: d.toISOString().slice(0, 10), heure: d.toISOString().slice(11, 16), dureeHeures: heures }
}

export function creneauValide(saisie: SaisieCreneau, maintenant: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(saisie.jour) || !/^\d{2}:\d{2}$/.test(saisie.heure)) return false
  return new Date(versCreneau(saisie).creneau_fin) > maintenant
}
