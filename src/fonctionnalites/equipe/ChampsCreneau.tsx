import { Champ } from '@/composants/ui/champ'
import { DUREES, type SaisieCreneau } from '@/lib/creneau'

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
      <div className="space-y-1.5">
        <label className="text-sm font-medium" htmlFor="duree-creneau">
          Durée prévue
        </label>
        <select
          id="duree-creneau"
          className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
          value={valeur.dureeHeures}
          onChange={(e) => surChangement({ ...valeur, dureeHeures: Number(e.target.value) })}
        >
          {DUREES.map((d) => (
            <option key={d.heures} value={d.heures}>
              {d.libelle}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
