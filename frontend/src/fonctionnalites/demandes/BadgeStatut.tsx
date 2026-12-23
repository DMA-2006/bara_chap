import { STATUTS, type Statut, type Ton } from '@/api/demandes'
import { Pastille, type TonPastille } from '@/composants/ui/pastille'

/** v5 : une pastille douce, fond teinté et texte foncé de la couleur de l'état. */
const TONS: Readonly<Record<Ton, TonPastille>> = {
  neutre: 'info',
  action: 'attention',
  succes: 'succes',
  alerte: 'erreur',
  fin: 'neutre',
}

export function BadgeStatut({ statut, className }: { statut: Statut; className?: string }) {
  const { libelle, ton } = STATUTS[statut]
  return (
    <Pastille ton={TONS[ton]} className={className}>
      {libelle}
    </Pastille>
  )
}
