/**
 * Horaires d'un prestataire : passage entre les plages du back (`{jour, debut, fin}`, triées)
 * et l'éditeur simple de l'écran (un jour = ouvert ou fermé, une heure de début et de fin).
 *
 * L'éditeur ne gère qu'une plage par jour. Si le back en a deux pour un jour (ex. matin et
 * après-midi), l'éditeur les présente comme une seule, du premier début à la dernière fin :
 * `plusieursPlages()` le signale pour prévenir avant d'enregistrer.
 */
import type { Jour, Plage } from '@/api/profil-prestataire'

export const JOURS: readonly Jour[] = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim']

export const NOMS_JOURS: Readonly<Record<Jour, { court: string; long: string }>> = {
  lun: { court: 'Lun', long: 'Lundi' },
  mar: { court: 'Mar', long: 'Mardi' },
  mer: { court: 'Mer', long: 'Mercredi' },
  jeu: { court: 'Jeu', long: 'Jeudi' },
  ven: { court: 'Ven', long: 'Vendredi' },
  sam: { court: 'Sam', long: 'Samedi' },
  dim: { court: 'Dim', long: 'Dimanche' },
}

export type JourEdite = { ouvert: boolean; debut: string; fin: string }
export type Semaine = Record<Jour, JourEdite>

const DEBUT_PAR_DEFAUT = '08:00'
const FIN_PAR_DEFAUT = '18:00'

const ferme = (): JourEdite => ({ ouvert: false, debut: DEBUT_PAR_DEFAUT, fin: FIN_PAR_DEFAUT })

export function semaineVide(): Semaine {
  return Object.fromEntries(JOURS.map((j) => [j, ferme()])) as Semaine
}

/** Les plages du back, en une semaine éditable (une plage par jour). */
export function versSemaine(plages: readonly Plage[]): Semaine {
  const semaine = semaineVide()
  for (const plage of plages) {
    const jour = semaine[plage.jour]
    if (!jour.ouvert) {
      semaine[plage.jour] = { ouvert: true, debut: plage.debut, fin: plage.fin }
    } else {
      jour.debut = plage.debut < jour.debut ? plage.debut : jour.debut
      jour.fin = plage.fin > jour.fin ? plage.fin : jour.fin
    }
  }
  return semaine
}

/** Vrai si un jour a plusieurs plages : l'éditeur les fusionnerait à l'enregistrement. */
export function plusieursPlages(plages: readonly Plage[]): boolean {
  const vus = new Set<Jour>()
  for (const { jour } of plages) {
    if (vus.has(jour)) return true
    vus.add(jour)
  }
  return false
}

/** La semaine éditée, en plages pour le back (jours fermés omis, ordre lundi → dimanche). */
export function versPlages(semaine: Semaine): Plage[] {
  return JOURS.filter((j) => semaine[j].ouvert).map((jour) => ({
    jour,
    debut: semaine[jour].debut,
    fin: semaine[jour].fin,
  }))
}

/** Les jours ouverts dont l'heure de fin n'est pas après celle du début. */
export function joursInvalides(semaine: Semaine): Jour[] {
  return JOURS.filter((j) => {
    const { ouvert, debut, fin } = semaine[j]
    return ouvert && (!/^\d{2}:\d{2}$/.test(debut) || !/^\d{2}:\d{2}$/.test(fin) || fin <= debut)
  })
}

/** Raccourci « Lun–Ven 8 h–18 h » : du lundi au vendredi, week-end fermé. */
export function semaineDeBureau(): Semaine {
  const semaine = semaineVide()
  for (const jour of JOURS.slice(0, 5)) semaine[jour] = { ouvert: true, debut: '08:00', fin: '18:00' }
  return semaine
}

/** « 08:00 » → « 8 h », « 13:30 » → « 13 h 30 ». */
export function formaterHeure(heure: string): string {
  const [h = '0', m = '00'] = heure.split(':')
  const heures = Number(h)
  return m === '00' ? `${heures} h` : `${heures} h ${m}`
}

/**
 * Les horaires en lignes lisibles, les jours consécutifs aux mêmes heures regroupés :
 * `[{ jours: 'Lun – Ven', heures: '8 h – 18 h' }, { jours: 'Sam', heures: '8 h – 14 h' }]`.
 */
export function resumerHoraires(plages: readonly Plage[]): { jours: string; heures: string }[] {
  const parJour = new Map<Jour, string>()
  for (const jour of JOURS) {
    const duJour = plages.filter((p) => p.jour === jour)
    if (duJour.length > 0) {
      parJour.set(jour, duJour.map((p) => `${formaterHeure(p.debut)} – ${formaterHeure(p.fin)}`).join(', '))
    }
  }
  const lignes: { premier: Jour; dernier: Jour; heures: string }[] = []
  let precedent: Jour | undefined
  for (const jour of JOURS) {
    const heures = parJour.get(jour)
    const derniere = lignes.at(-1)
    if (heures === undefined) {
      precedent = undefined
      continue
    }
    if (derniere && precedent && derniere.heures === heures && derniere.dernier === precedent) {
      derniere.dernier = jour
    } else {
      lignes.push({ premier: jour, dernier: jour, heures })
    }
    precedent = jour
  }
  return lignes.map(({ premier, dernier, heures }) => ({
    jours:
      premier === dernier ? NOMS_JOURS[premier].court : `${NOMS_JOURS[premier].court} – ${NOMS_JOURS[dernier].court}`,
    heures,
  }))
}
