/** L'activité récente de l'accueil client, regroupée par date comme un historique Wave. */
import type { Demande } from '@/api/demandes'

const JOUR_MS = 24 * 60 * 60_000

/** Jour civil à Abidjan (UTC toute l'année), en nombre de jours depuis 1970. */
const jourCivil = (date: Date) => Math.floor(date.getTime() / JOUR_MS)

export type Periode = 'Aujourd’hui' | 'Hier' | 'Cette semaine' | 'Ce mois-ci' | 'Plus tôt'

export function periode(iso: string, maintenant: Date): Periode {
  const ecart = jourCivil(maintenant) - jourCivil(new Date(iso))
  if (ecart <= 0) return 'Aujourd’hui'
  if (ecart === 1) return 'Hier'
  if (ecart < 7) return 'Cette semaine'
  if (ecart < 31) return 'Ce mois-ci'
  return 'Plus tôt'
}

/** Les plus récentes d'abord, en groupes consécutifs de même période. */
export function regrouperParPeriode(
  demandes: readonly Demande[],
  maintenant: Date,
): { periode: Periode; demandes: Demande[] }[] {
  const groupes: { periode: Periode; demandes: Demande[] }[] = []
  for (const demande of [...demandes].sort((a, b) => b.cree_le.localeCompare(a.cree_le))) {
    const p = periode(demande.cree_le, maintenant)
    const dernier = groupes.at(-1)
    if (dernier?.periode === p) dernier.demandes.push(demande)
    else groupes.push({ periode: p, demandes: [demande] })
  }
  return groupes
}

const nombre = new Intl.NumberFormat('fr-FR')

/**
 * « 48 000 F » : le format court des montants du tableau de bord. L'espace fine insécable
 * d'Intl est remplacée par une insécable ordinaire, plus lisible dans les grands chiffres.
 */
export const montant = (n: number) => `${nombre.format(n).replace(/\u202f/g, '\u00a0')}\u00a0F`
