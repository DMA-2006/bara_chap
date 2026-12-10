/** Libellés des paiements, communs au client, au réparateur et à l'équipe. */
import type { Schema } from '@/api/types'

export const OBJETS_PAIEMENT: Readonly<Record<Schema<'Objet'>, string>> = {
  acompte: 'Acompte',
  solde: 'Solde',
  materiaux: 'Avance matériaux',
  main_oeuvre: 'Main-d’œuvre',
  remboursement: 'Remboursement',
}

export const MOYENS_PAIEMENT: Readonly<Record<Schema<'Moyen'>, string>> = {
  wave: 'Wave',
  orange_money: 'Orange Money',
  mtn_money: 'MTN Money',
  moov_money: 'Moov Money',
  especes: 'Espèces',
  virement: 'Virement',
  cheque: 'Chèque',
}
