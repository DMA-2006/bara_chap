/** Les textes de la page d'accueil, séparés de la mise en page. */
import {
  BadgeCheck,
  Camera,
  ClipboardCheck,
  FileText,
  type LucideIcon,
  MessageSquareText,
  ShieldCheck,
  Wrench,
} from 'lucide-react'

import type { Metier } from '@/api/demandes'

export const DESCRIPTIONS_METIERS: Readonly<Record<Metier, { texte: string; exemples: string }>> = {
  plomberie: {
    texte: 'Fuites, canalisations bouchées, sanitaires et chauffe-eau.',
    exemples: 'Fuite · WC · Évier · Chauffe-eau',
  },
  climatisation: {
    texte: 'Entretien, recharge de gaz, pannes et installation de splits.',
    exemples: 'Entretien · Gaz · Split · Bruit',
  },
  electricite: {
    texte: 'Coupures, disjoncteurs, prises, éclairage et tableaux.',
    exemples: 'Coupure · Prise · Tableau · Éclairage',
  },
}

export const ETAPES: readonly { titre: string; texte: string; icone: LucideIcon }[] = [
  {
    titre: 'Décrivez la panne',
    texte: 'Quelques photos ou une note vocale, depuis votre téléphone.',
    icone: Camera,
  },
  {
    titre: 'Recevez un devis',
    texte: 'Nous consultons nos réparateurs et vous envoyons un prix ferme.',
    icone: FileText,
  },
  {
    titre: 'Un pro intervient',
    texte: 'Après votre accord, un réparateur vérifié vient sur place.',
    icone: Wrench,
  },
  {
    titre: 'Validez le travail',
    texte: 'Photos avant et après à l’appui. Vous validez, la facture suit.',
    icone: ClipboardCheck,
  },
]

export const GARANTIES: readonly { icone: LucideIcon; titre: string; texte: string }[] = [
  {
    icone: BadgeCheck,
    titre: 'Réparateurs vérifiés',
    texte: 'Identité contrôlée, références appelées, contrat signé.',
  },
  {
    icone: FileText,
    titre: 'Prix annoncé à l’avance',
    texte: 'Le devis est fixé et accepté avant le début des travaux.',
  },
  {
    icone: MessageSquareText,
    titre: 'Un suivi à chaque étape',
    texte: 'Devis, rendez-vous, preuves en photos : tout est dans votre espace.',
  },
  {
    icone: ShieldCheck,
    titre: 'Garantie 30 jours',
    texte: 'La panne revient ? Le réparateur repasse, sans frais.',
  },
]
