/** Les phrases simples des écrans de traçabilité (logique pure, testée à part). */
import { formaterF } from '@/api/activite-equipe'
import { STATUTS } from '@/api/demandes'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import type { Bougie, EntreeJournal, JourArgent, Sante } from '@/api/tracabilite'

const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const jourSemaine = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' })
const date = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`)

/** « 7 déc. » */
export const libelleJour = (iso: string) => jourCourt.format(date(iso)).replace('.', '')

/** Les jours comptés dans une bougie (une semaine coupée au début ou à la fin en a moins). */
function joursDansLaBougie(b: Bougie, jours: readonly JourArgent[]): number {
  const debut = date(b.debut).getTime()
  return jours.filter((j) => {
    const t = date(j.jour).getTime()
    return t >= debut && t < debut + 7 * 86_400_000
  }).length
}

export function moyenneDuJour(b: Bougie, jours: readonly JourArgent[]): number {
  return Math.round(b.total / Math.max(1, joursDansLaBougie(b, jours)))
}

/** « Semaine du 7 déc. : 412 000 F encaissés. Meilleur jour mardi (180 000 F). En hausse. » */
export function phraseBougie(b: Bougie): string {
  if (b.total === 0) return `Semaine du ${libelleJour(b.debut)} : aucun encaissement.`
  const tendance =
    b.cloture > b.ouverture ? 'Elle finit en hausse.' : b.cloture < b.ouverture ? 'Elle finit en baisse.' : ''
  return `Semaine du ${libelleJour(b.debut)} : ${formaterF(b.total)} encaissés. Meilleur jour : ${jourSemaine.format(
    date(b.meilleur_jour),
  )} (${formaterF(b.haut)}). ${tendance}`.trim()
}

/** « Mardi 9 déc. : 180 000 F reçus, 60 000 F versés. » */
export function phraseJour(j: JourArgent): string {
  const nom = jourSemaine.format(date(j.jour))
  const titre = `${nom.charAt(0).toUpperCase()}${nom.slice(1)} ${libelleJour(j.jour)}`
  if (j.nombre === 0) return `${titre} : aucun mouvement.`
  return `${titre} : ${formaterF(j.entrant)} reçus, ${formaterF(j.sortant)} versés.`
}

/** Ce que dit une ligne du journal, sans jargon. */
export function phraseEntree(e: EntreeJournal): string {
  const montant = e.montant != null ? formaterF(e.montant) : ''
  const moyen = e.moyen ? ` par ${MOYENS_PAIEMENT[e.moyen]}` : ''
  const objet = e.objet ? OBJETS_PAIEMENT[e.objet].toLowerCase() : 'paiement'
  switch (e.genre) {
    case 'statut':
      return e.nouveau_statut ? `Dossier passé à « ${STATUTS[e.nouveau_statut].libelle} »` : 'Dossier modifié'
    case 'paiement':
      return e.sens === 'sortant' ? `${montant} versés (${objet})${moyen}` : `${montant} reçus (${objet})${moyen}`
    case 'annulation_paiement':
      return `Paiement de ${montant} annulé (${objet})`
    case 'retenue':
      return `Retenue de ${montant} sur un réparateur`
  }
}

/** Au-delà, une réponse se sent lente. */
export const LENT_MS = 800

export function problemesSante(s: Sante): string[] {
  const problemes: string[] = []
  if (!s.base_ok) problemes.push('La base de données ne répond pas.')
  if (s.erreurs_serveur > 0)
    problemes.push(`${s.erreurs_serveur} erreur${s.erreurs_serveur > 1 ? 's' : ''} du serveur.`)
  if (s.taches_en_retard > 0)
    problemes.push(
      `${s.taches_en_retard} tâche${s.taches_en_retard > 1 ? 's' : ''} planifiée${s.taches_en_retard > 1 ? 's' : ''} en retard.`,
    )
  if (s.p95_ms > LENT_MS) problemes.push('Certaines réponses sont lentes.')
  return problemes
}

/** « GET /api/v1/admin/indicateurs » → méthode, chemin sans préfixe, section. */
const METHODES_HTTP = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])

export function decouperRoute(route: string): { methode: string; chemin: string; section: string } {
  const [premier = '', ...reste] = route.trim().split(/\s+/)
  const avecMethode = METHODES_HTTP.has(premier.toUpperCase()) && reste.length > 0
  const methode = avecMethode ? premier.toUpperCase() : ''
  const brut = avecMethode ? reste.join(' ') : route.trim()
  // Une requête vers une adresse que l'API ne connaît pas n'a pas de chemin lisible.
  if (!brut.startsWith('/')) return { methode, chemin: brut, section: 'autres' }
  const chemin = brut.replace(/^\/api\/v\d+/, '') || '/'
  const section = chemin.split('/').find((morceau) => morceau && !morceau.startsWith('{')) ?? 'racine'
  return { methode, chemin, section }
}

/** La vitesse en mots, avec sa couleur. */
export function vitesse(ms: number): { mot: string; classe: string } {
  if (ms > LENT_MS) return { mot: 'Lente', classe: 'bg-destructive/10 text-erreur-fonce' }
  if (ms > LENT_MS / 2) return { mot: 'Correcte', classe: 'bg-attention/15 text-attention-fonce' }
  return { mot: 'Rapide', classe: 'bg-succes/12 text-succes-fonce' }
}
