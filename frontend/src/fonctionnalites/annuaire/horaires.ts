/**
 * Horaires d'un prestataire : affichage groupé (« Lun – Ven : 8 h – 18 h ») et « ouvert
 * maintenant ». Les heures sont celles d'Abidjan, qui vit à UTC+0 toute l'année : l'heure
 * UTC de l'appareil suffit, quel que soit le fuseau réglé sur le téléphone.
 */
import type { Jour, Plage } from '@/api/annuaire'

export const JOURS: readonly Jour[] = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']

const COURTS: Readonly<Record<Jour, string>> = {
  lun: 'Lun',
  mar: 'Mar',
  mer: 'Mer',
  jeu: 'Jeu',
  ven: 'Ven',
  sam: 'Sam',
  dim: 'Dim',
}

const LONGS: Readonly<Record<Jour, string>> = {
  lun: 'lundi',
  mar: 'mardi',
  mer: 'mercredi',
  jeu: 'jeudi',
  ven: 'vendredi',
  sam: 'samedi',
  dim: 'dimanche',
}

/** « 08:00 » → « 8 h » ; « 13:30 » → « 13 h 30 ». */
export function formaterHeure(hhmm: string): string {
  const [h = '0', m = '00'] = hhmm.split(':')
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`
}

const versMinutes = (hhmm: string) => {
  const [h = '0', m = '0'] = hhmm.split(':')
  return Number(h) * 60 + Number(m)
}

function heuresDuJour(horaires: readonly Plage[], jour: Jour): string {
  const plages = horaires
    .filter((p) => p.jour === jour)
    .sort((a, b) => versMinutes(a.debut) - versMinutes(b.debut))
    .map((p) => `${formaterHeure(p.debut)} – ${formaterHeure(p.fin)}`)
  return plages.length > 0 ? plages.join(', ') : 'Fermé'
}

export type LigneHoraire = { jours: string; heures: string; ferme: boolean }

/**
 * Les 7 jours, les jours consécutifs aux mêmes heures regroupés :
 * `[{ jours: 'Lun – Ven', heures: '8 h – 18 h' }, { jours: 'Sam', … }, { jours: 'Dim', heures: 'Fermé' }]`.
 * Vide si aucun horaire n'est donné.
 */
export function lignesHoraires(horaires: readonly Plage[]): LigneHoraire[] {
  if (horaires.length === 0) return []
  const lignes: LigneHoraire[] = []
  let debut = 0
  for (let i = 1; i <= JOURS.length; i++) {
    const precedent = heuresDuJour(horaires, JOURS[i - 1]!)
    if (i < JOURS.length && heuresDuJour(horaires, JOURS[i]!) === precedent) continue
    const premier = COURTS[JOURS[debut]!]
    const dernier = COURTS[JOURS[i - 1]!]
    lignes.push({
      jours: debut === i - 1 ? premier : `${premier} – ${dernier}`,
      heures: precedent,
      ferme: precedent === 'Fermé',
    })
    debut = i
  }
  return lignes
}

/** Le jour de la semaine et les minutes depuis minuit, à Abidjan (UTC). */
function instant(maintenant: Date): { jour: number; minutes: number } {
  // getUTCDay : 0 = dimanche ; JOURS commence au lundi.
  return { jour: (maintenant.getUTCDay() + 6) % 7, minutes: maintenant.getUTCHours() * 60 + maintenant.getUTCMinutes() }
}

export type Ouverture =
  { etat: 'inconnu' } | { etat: 'ouvert'; jusqua: string } | { etat: 'ferme'; prochaine: string | null }

/** Ouvert maintenant ? Sinon, la prochaine ouverture (« lundi à 8 h », « demain à 8 h », « à 14 h »). */
export function ouverture(horaires: readonly Plage[], maintenant: Date): Ouverture {
  if (horaires.length === 0) return { etat: 'inconnu' }
  const { jour, minutes } = instant(maintenant)
  const aujourdhui = JOURS[jour]!
  const enCours = horaires.find(
    (p) => p.jour === aujourdhui && versMinutes(p.debut) <= minutes && minutes < versMinutes(p.fin),
  )
  if (enCours) return { etat: 'ouvert', jusqua: formaterHeure(enCours.fin) }

  for (let ecart = 0; ecart < 7; ecart++) {
    const cible = JOURS[(jour + ecart) % 7]!
    const suivantes = horaires
      .filter((p) => p.jour === cible && (ecart > 0 || versMinutes(p.debut) > minutes))
      .sort((a, b) => versMinutes(a.debut) - versMinutes(b.debut))
    const premiere = suivantes[0]
    if (premiere) {
      const quand = ecart === 0 ? '' : ecart === 1 ? 'demain ' : `${LONGS[cible]} `
      return { etat: 'ferme', prochaine: `${quand}à ${formaterHeure(premiere.debut)}` }
    }
  }
  return { etat: 'ferme', prochaine: null }
}
