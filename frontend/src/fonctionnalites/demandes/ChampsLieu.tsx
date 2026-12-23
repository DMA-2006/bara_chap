/**
 * « Où ? » : l'épingle sur la carte intégrée (ChoixPosition : « Ma position » au GPS précis,
 * épingle déplaçable, commune détectée, Plus Code), puis le quartier, un repère et la personne
 * à demander sur place. Tout reste dans l'application : aucun lien vers une autre carte.
 * Utilisable dans n'importe quel formulaire react-hook-form dont le schéma inclut `schemaLieu`
 * (voir lieu.ts).
 */
import { HandPointing } from '@phosphor-icons/react'
import { useState } from 'react'
import { type FieldErrors, useWatch } from 'react-hook-form'

import type { Commune } from '@/api/types'
import { ChoixPosition } from '@/composants/carte/ChoixPosition'
import { Champ } from '@/composants/ui/champ'

import { estCentreDeCommune, type FormulaireAvecLieu, type SaisieLieu } from './lieu'

export function ChampsLieu({
  formulaire,
  surCommune,
}: {
  formulaire: FormulaireAvecLieu
  /** La commune détectée sous l'épingle (pour pré-remplir celle de la demande). */
  surCommune?: (commune: Commune) => void
}) {
  const [latitude, longitude] = useWatch({ control: formulaire.control, name: ['lieu.latitude', 'lieu.longitude'] })
  const [approximatif, setApproximatif] = useState(false)
  const erreurs: FieldErrors<SaisieLieu> = formulaire.formState.errors.lieu ?? {}
  const valeur = latitude !== null && longitude !== null ? { latitude, longitude } : null

  return (
    <fieldset className="space-y-4">
      <legend className="sr-only">Lieu d’intervention</legend>
      <div className="rounded-2xl bg-card p-3 shadow-carte sm:p-4">
        <ChoixPosition
          valeur={valeur}
          hauteur={280}
          surChoix={(choix) => {
            const centre = estCentreDeCommune(choix)
            setApproximatif(centre)
            const options = { shouldDirty: true, shouldValidate: formulaire.formState.isSubmitted }
            formulaire.setValue('lieu.latitude', centre ? null : choix.latitude, options)
            formulaire.setValue('lieu.longitude', centre ? null : choix.longitude, options)
            formulaire.setValue('lieu.precision', null)
            if (choix.commune) surCommune?.(choix.commune)
          }}
        />
        {approximatif && (
          <p
            role="status"
            className="mt-2 flex items-center gap-2 rounded-xl bg-attention/18 px-3 py-2.5 text-sm font-semibold text-attention-fonce"
          >
            <HandPointing className="size-5 shrink-0" weight="fill" aria-hidden />
            Glissez l’épingle jusqu’au lieu exact.
          </p>
        )}
      </div>

      <div className="space-y-4 rounded-2xl bg-card p-4 shadow-carte sm:p-5">
        <Champ
          libelle="Quartier"
          placeholder="Ex. : Riviera 3"
          autoComplete="address-level3"
          erreur={erreurs.quartier?.message}
          {...formulaire.register('lieu.quartier')}
        />
        <Champ
          libelle="Repère"
          placeholder="Ex. : derrière la pharmacie"
          erreur={erreurs.repere?.message}
          {...formulaire.register('lieu.repere')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ
            libelle="Contact sur place"
            autoComplete="name"
            erreur={erreurs.contact_nom?.message}
            {...formulaire.register('lieu.contact_nom')}
          />
          <Champ
            libelle="Son téléphone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            erreur={erreurs.contact_telephone?.message}
            {...formulaire.register('lieu.contact_telephone')}
          />
        </div>
      </div>
    </fieldset>
  )
}
