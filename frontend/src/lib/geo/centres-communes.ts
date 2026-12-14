/**
 * Centres des communes (mairie ou centre-ville, valeurs publiques arrondies) : la même table que
 * le back (`backend/app/modules/referentiel.py`). Sert au repli « Choisir ma commune » quand le
 * téléphone ne donne pas sa position, et à trouver la commune la plus proche hors ligne.
 *
 *   CENTRES_COMMUNES.yopougon            → { latitude: 5.34, longitude: -4.085 }
 *   communeLaPlusProche({ latitude, longitude }) → 'yopougon'
 */
import type { Commune } from '@/api/types'

import { distanceKm, type PointGeo } from './distance'

export const CENTRES_COMMUNES: Readonly<Record<Commune, PointGeo>> = {
  abobo: { latitude: 5.425, longitude: -4.02 },
  adjame: { latitude: 5.365, longitude: -4.023 },
  anyama: { latitude: 5.4947, longitude: -4.0517 },
  attecoube: { latitude: 5.342, longitude: -4.045 },
  bingerville: { latitude: 5.355, longitude: -3.885 },
  cocody: { latitude: 5.36, longitude: -3.98 },
  koumassi: { latitude: 5.295, longitude: -3.955 },
  marcory: { latitude: 5.305, longitude: -3.985 },
  plateau: { latitude: 5.325, longitude: -4.02 },
  port_bouet: { latitude: 5.255, longitude: -3.93 },
  songon: { latitude: 5.315, longitude: -4.26 },
  treichville: { latitude: 5.298, longitude: -4.006 },
  yopougon: { latitude: 5.34, longitude: -4.085 },
  abengourou: { latitude: 6.7297, longitude: -3.4964 },
  aboisso: { latitude: 5.4667, longitude: -3.2 },
  adzope: { latitude: 6.1069, longitude: -3.8603 },
  agboville: { latitude: 5.9281, longitude: -4.2131 },
  assinie: { latitude: 5.13, longitude: -3.3 },
  bondoukou: { latitude: 8.04, longitude: -2.8 },
  bongouanou: { latitude: 6.65, longitude: -4.2 },
  bouafle: { latitude: 6.99, longitude: -5.7442 },
  bouake: { latitude: 7.69, longitude: -5.03 },
  bouna: { latitude: 9.2667, longitude: -3.0 },
  boundiali: { latitude: 9.5167, longitude: -6.4833 },
  dabou: { latitude: 5.3256, longitude: -4.3767 },
  daloa: { latitude: 6.8774, longitude: -6.4502 },
  danane: { latitude: 7.2667, longitude: -8.15 },
  dimbokro: { latitude: 6.65, longitude: -4.7 },
  divo: { latitude: 5.8372, longitude: -5.3572 },
  duekoue: { latitude: 6.7333, longitude: -7.35 },
  ferkessedougou: { latitude: 9.6, longitude: -5.2 },
  gagnoa: { latitude: 6.1319, longitude: -5.9506 },
  grand_bassam: { latitude: 5.2118, longitude: -3.7388 },
  grand_lahou: { latitude: 5.14, longitude: -5.02 },
  guiglo: { latitude: 6.5436, longitude: -7.4933 },
  issia: { latitude: 6.4922, longitude: -6.5856 },
  jacqueville: { latitude: 5.2, longitude: -4.4167 },
  katiola: { latitude: 8.1333, longitude: -5.1 },
  korhogo: { latitude: 9.458, longitude: -5.6296 },
  lakota: { latitude: 5.85, longitude: -5.6833 },
  man: { latitude: 7.4125, longitude: -7.5538 },
  mankono: { latitude: 8.0586, longitude: -6.1897 },
  odienne: { latitude: 9.51, longitude: -7.5692 },
  oume: { latitude: 6.3833, longitude: -5.4167 },
  san_pedro: { latitude: 4.7485, longitude: -6.6363 },
  sassandra: { latitude: 4.95, longitude: -6.0833 },
  seguela: { latitude: 7.9611, longitude: -6.6731 },
  sinfra: { latitude: 6.6167, longitude: -5.9167 },
  soubre: { latitude: 5.7856, longitude: -6.6083 },
  tiassale: { latitude: 5.8983, longitude: -4.8228 },
  touba: { latitude: 8.2833, longitude: -7.6833 },
  toumodi: { latitude: 6.55, longitude: -5.0167 },
  yamoussoukro: { latitude: 6.8276, longitude: -5.2893 },
}

/** La commune dont le centre est le plus proche du point (calcul local, sans réseau). */
export function communeLaPlusProche(point: PointGeo): Commune {
  let meilleure: Commune = 'plateau'
  let min = Number.POSITIVE_INFINITY
  for (const [commune, centre] of Object.entries(CENTRES_COMMUNES) as [Commune, PointGeo][]) {
    const d = distanceKm(point, centre)
    if (d < min) {
      min = d
      meilleure = commune
    }
  }
  return meilleure
}
