/** Les écrans de l'introduction, dans l'ordre : peu de mots, une idée par écran. */
export type IllustrationIntro = 'panne' | 'pros' | 'paiement' | 'suivi'

export type EcranIntro = {
  illustration: IllustrationIntro
  titre: string
  texte: string
  /** La teinte du fond de l'écran (le fond glisse d'une couleur à l'autre). */
  fond: string
}

export const ECRANS_INTRO: readonly EcranIntro[] = [
  {
    illustration: 'panne',
    titre: 'Une panne ? Dites-le en 30 secondes',
    texte: 'Une photo, une note vocale, et c’est envoyé. Pas besoin de savoir le nom de la panne.',
    fond: '#fff1ec',
  },
  {
    illustration: 'pros',
    titre: 'Des pros vérifiés, près de chez vous',
    texte: 'Identité contrôlée, avis des clients, métier prouvé. Vous voyez qui vient avant qu’il arrive.',
    fond: '#eef5ff',
  },
  {
    illustration: 'paiement',
    titre: 'Un prix clair, payé en sécurité',
    texte: 'Le devis avant les travaux. Vous payez par Wave ou Mobile Money, et c’est garanti.',
    fond: '#edf9f1',
  },
  {
    illustration: 'suivi',
    titre: 'Suivez votre réparateur en direct',
    texte: 'Sur la carte, comme un taxi : où il est, et dans combien de temps il arrive.',
    fond: '#f4f0ff',
  },
]

/** Le drapeau « introduction déjà vue » (voir guidage/memoire.ts). */
export const SUJET_INTRO = 'introduction'
