import { CaretDown } from '@phosphor-icons/react'

import { Champ } from '@/composants/ui/champ'
import { classesLibelle, classesSaisie } from '@/composants/ui/saisie'
import { DUREES, type SaisieCreneau } from '@/lib/creneau'
import { cn } from '@/lib/utils'

/** Jour, heure d'arrivée et durée, à l'heure d'Abidjan. */
export function ChampsCreneau({
  valeur,
  surChangement,
}: {
  valeur: SaisieCreneau
  surChangement: (valeur: SaisieCreneau) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Champ
        libelle="Jour"
        type="date"
        value={valeur.jour}
        onChange={(e) => surChangement({ ...valeur, jour: e.target.value })}
      />
      <Champ
        libelle="Arrivée (heure d’Abidjan)"
        type="time"
        step={900}
        value={valeur.heure}
        onChange={(e) => surChangement({ ...valeur, heure: e.target.value })}
      />
      <div className="space-y-2">
        <label className={classesLibelle} htmlFor="duree-creneau">
          Durée prévue
        </label>
        <div className="relative">
          <select
            id="duree-creneau"
            className={cn(classesSaisie, 'h-12 appearance-none pr-11')}
            value={valeur.dureeHeures}
            onChange={(e) => surChangement({ ...valeur, dureeHeures: Number(e.target.value) })}
          >
            {DUREES.map((d) => (
              <option key={d.heures} value={d.heures}>
                {d.libelle}
              </option>
            ))}
          </select>
          <CaretDown
            className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      </div>
    </div>
  )
}
