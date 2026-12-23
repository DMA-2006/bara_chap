/**
 * Les textes du guidage : très peu de mots, un verbe, des icônes. Les cartes de bienvenue sont
 * adaptées au mode ; `illustration` choisit le dessin (Illustrations.tsx).
 */
export type ModeGuide = 'client' | 'prestataire'

export type CarteBienvenue = {
  titre: string
  texte: string
  illustration: 'services' | 'radar' | 'suivi' | 'demandes' | 'prix' | 'paiement'
}

export const CARTES_BIENVENUE: Readonly<Record<ModeGuide, readonly CarteBienvenue[]>> = {
  client: [
    {
      titre: 'Dites ce qu’il vous faut',
      texte: 'Une fuite, une panne, des travaux : choisissez le service et ajoutez une photo.',
      illustration: 'services',
    },
    {
      titre: 'On trouve un pro près de chez vous',
      texte: 'Des pros vérifiés, dans votre commune.',
      illustration: 'radar',
    },
    {
      titre: 'Suivez tout ici',
      texte: 'Le prix, l’arrivée du pro, la fin des travaux : tout s’affiche sur votre écran.',
      illustration: 'suivi',
    },
  ],
  prestataire: [
    {
      titre: 'Des clients près de chez vous',
      texte: 'Les demandes de votre métier, dans vos communes, arrivent ici.',
      illustration: 'demandes',
    },
    {
      titre: 'Donnez votre prix',
      texte: 'Main-d’œuvre, matériel, délai : vous choisissez.',
      illustration: 'prix',
    },
    {
      titre: 'Travaillez, soyez payé',
      texte: 'Photos avant et après, puis le paiement sur votre Mobile Money.',
      illustration: 'paiement',
    },
  ],
}

export type QuestionAide = { question: string; reponse: string }

/** Les 5 réponses de la feuille « Aide », par mode. */
export const QUESTIONS_AIDE: Readonly<Record<ModeGuide | 'equipe', readonly QuestionAide[]>> = {
  client: [
    {
      question: 'Comment demander un pro ?',
      reponse: 'Touchez le bouton rouge « Exposer » en bas, choisissez le service, ajoutez une photo, envoyez.',
    },
    {
      question: 'Combien ça coûte ?',
      reponse: 'Vous recevez un prix avant tout travail. Rien n’est dû tant que vous n’avez pas accepté.',
    },
    {
      question: 'Où voir ma demande ?',
      reponse: 'Dans « Demandes » : chaque étape s’affiche, du prix à la fin des travaux.',
    },
    {
      question: 'Trouver un pro près de chez moi',
      reponse: 'Touchez « Pros » : les plus proches de vous sont en haut de la liste.',
    },
    {
      question: 'Un problème après les travaux ?',
      reponse: 'Ouvrez la demande et touchez « La panne est revenue » : c’est couvert par la garantie.',
    },
  ],
  prestataire: [
    {
      question: 'Où trouver du travail ?',
      reponse: 'Touchez « Opportunités » : les demandes de votre métier, près de vous.',
    },
    {
      question: 'Comment donner mon prix ?',
      reponse: 'Ouvrez une demande, indiquez la main-d’œuvre, le matériel et le délai, puis envoyez.',
    },
    {
      question: 'Le jour du chantier',
      reponse: 'Dans « Missions » : photos avant, « Démarrer », photos après, « Terminer ».',
    },
    {
      question: 'Quand suis-je payé ?',
      reponse: 'Après la validation du client, sur votre numéro Mobile Money (« Paiements »).',
    },
    {
      question: 'Mon compte n’est pas encore validé',
      reponse: 'Complétez votre dossier (photo, pièce d’identité, référence) : BARA’CHAP le vérifie vite.',
    },
  ],
  equipe: [
    {
      question: 'Par où commencer ?',
      reponse: 'Le tableau de bord montre ce qui attend : nouvelles demandes et réparateurs à examiner.',
    },
    {
      question: 'Préparer un devis',
      reponse: 'Ouvrez la demande, consultez des réparateurs, puis préparez le devis à partir de leurs prix.',
    },
    {
      question: 'Valider un réparateur',
      reponse: 'Rubrique « Réparateurs », filtre « À examiner » : vérifiez le dossier puis validez.',
    },
    {
      question: 'Affecter un réparateur',
      reponse: 'Une fois l’acompte reçu, la section « Affectation » de la demande dit ce qui manque.',
    },
  ],
}

/** L'adresse e-mail professionnelle de BARA'CHAP, pour nous écrire. */
export const COURRIEL_CONTACT = 'direction@barachap.com'

/** Le numéro de l'assistance BARA'CHAP (facultatif, `VITE_CONTACT_TELEPHONE`, ex. +2250700000000). */
export function telephoneAssistance(): string | null {
  const brut = import.meta.env.VITE_CONTACT_TELEPHONE?.replace(/[^\d+]/g, '') ?? ''
  return brut.length >= 8 ? brut : null
}
