/** Éditeur d'horaires simple : par jour, ouvert ou fermé, et l'heure de début et de fin. */
import { Lightning } from '@phosphor-icons/react'

import type { Jour } from '@/api/profil-prestataire'
import { Bouton } from '@/composants/ui/bouton'
import { cn } from '@/lib/utils'

import { Interrupteur } from './Disponibilite'
import { JOURS, joursInvalides, NOMS_JOURS, type Semaine, semaineDeBureau } from './horaires'

const classesHeure =
  'h-11 w-full min-w-[6.5rem] rounded-xl border bg-card px-2.5 text-center text-sm font-semibold tabular-nums transition-colors focus-visible:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10 aria-invalid:border-destructive'

export function EditeurHoraires({ semaine, surChangement }: { semaine: Semaine; surChangement: (s: Semaine) => void }) {
  const invalides = new Set(joursInvalides(semaine))
  const changer = (jour: Jour, champ: Partial<Semaine[Jour]>) =>
    surChangement({ ...semaine, [jour]: { ...semaine[jour], ...champ } })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Bouton variante="doux" taille="petite" onClick={() => surChangement(semaineDeBureau())}>
          <Lightning className="size-4" weight="fill" aria-hidden />
          Lun–Ven 8 h–18 h
        </Bouton>
      </div>
      <ul className="divide-y overflow-hidden rounded-2xl border">
        {JOURS.map((jour) => {
          const { ouvert, debut, fin } = semaine[jour]
          const invalide = invalides.has(jour)
          return (
            <li key={jour} className={cn('px-3.5 py-2.5', !ouvert && 'bg-muted/40')}>
              <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
                <Interrupteur
                  actif={ouvert}
                  libelle={`${NOMS_JOURS[jour].long} : ouvert`}
                  surChangement={(valeur) => changer(jour, { ouvert: valeur })}
                />
                <span className={cn('w-20 shrink-0 text-sm font-semibold', !ouvert && 'text-muted-foreground')}>
                  {NOMS_JOURS[jour].long}
                </span>
                {ouvert ? (
                  <div className="flex w-full items-center gap-1.5 sm:w-auto sm:min-w-0 sm:flex-1">
                    <input
                      type="time"
                      step={900}
                      aria-label={`${NOMS_JOURS[jour].long} : début`}
                      aria-invalid={invalide || undefined}
                      className={classesHeure}
                      value={debut}
                      onChange={(e) => changer(jour, { debut: e.target.value })}
                    />
                    <span aria-hidden className="text-muted-foreground">
                      –
                    </span>
                    <input
                      type="time"
                      step={900}
                      aria-label={`${NOMS_JOURS[jour].long} : fin`}
                      aria-invalid={invalide || undefined}
                      className={classesHeure}
                      value={fin}
                      onChange={(e) => changer(jour, { fin: e.target.value })}
                    />
                  </div>
                ) : (
                  <span className="ml-auto text-sm text-muted-foreground">Fermé</span>
                )}
              </div>
              {invalide && (
                <p className="mt-1 text-[13px] font-medium text-destructive">
                  L’heure de fin doit être après le début.
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
