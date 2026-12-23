/**
 * Proximité côté prestataire : la distance de sa position de travail jusqu'à une mission.
 * Calculée dans le téléphone, à vol d'oiseau (aucun service externe).
 */
import type { Mission } from '@/api/reparateur'
import { distanceKm, type PointGeo } from '@/lib/geo/distance'
import type { EtatPosition } from '@/lib/geo/usePosition'

/** Le point GPS du client d'une mission, s'il a été donné. */
export function pointMission(mission: Pick<Mission, 'lieu'>): PointGeo | undefined {
  const lieu = mission.lieu
  if (!lieu || lieu.latitude === null || lieu.longitude === null) return undefined
  return { latitude: lieu.latitude, longitude: lieu.longitude }
}

/** De ma position (de travail ou du téléphone) jusqu'au client ; `undefined` si l'un manque. */
export function distanceMission(
  depuis: PointGeo | null | undefined,
  mission: Pick<Mission, 'lieu'>,
): number | undefined {
  const arrivee = pointMission(mission)
  return depuis && arrivee ? distanceKm(depuis, arrivee) : undefined
}

/** Un mètre : en dessous, l'épingle est encore là où le GPS l'a posée. */
const MEME_POINT_KM = 0.001

/** La précision du GPS, seulement si le lieu choisi est bien le point lu (épingle non déplacée). */
export function precisionDuChoix(etat: EtatPosition, choix: PointGeo): number | null {
  if (etat.statut !== 'ok' || etat.source !== 'gps') return null
  return distanceKm({ latitude: etat.lat, longitude: etat.lng }, choix) < MEME_POINT_KM ? etat.precision_m : null
}
