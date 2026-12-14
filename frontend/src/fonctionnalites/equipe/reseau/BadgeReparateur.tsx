import { STATUTS_REPARATEUR, type StatutReparateur } from '@/api/reseau-reparateurs'
import { Pastille } from '@/composants/ui/pastille'

/** Le statut d'un réparateur, en pastille douce v5 (vert validé, ambre à examiner…). */
export function BadgeReparateur({ statut, className }: { statut: StatutReparateur; className?: string }) {
  const { libelle, ton } = STATUTS_REPARATEUR[statut]
  return (
    <Pastille ton={ton} className={className}>
      {libelle}
    </Pastille>
  )
}
