/**
 * Lieu d'intervention : position GPS du téléphone et/ou adresse, et la personne à demander.
 * Utilisable dans n'importe quel formulaire react-hook-form dont le schéma inclut `schemaLieu`
 * (voir lieu.ts).
 */
import { LocateFixed, MapPin } from 'lucide-react'
import { useState } from 'react'
import { type FieldErrors, useWatch } from 'react-hook-form'

import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { type ErreurPosition, lienCarte, lirePosition, MESSAGES_POSITION } from '@/lib/position'

import type { FormulaireAvecLieu, SaisieLieu } from './lieu'

export function ChampsLieu({ formulaire }: { formulaire: FormulaireAvecLieu }) {
  const [recherche, setRecherche] = useState(false)
  const [erreurPosition, setErreurPosition] = useState<ErreurPosition>()
  const [latitude, longitude, precision] = useWatch({
    control: formulaire.control,
    name: ['lieu.latitude', 'lieu.longitude', 'lieu.precision'],
  })
  const erreurs: FieldErrors<SaisieLieu> = formulaire.formState.errors.lieu ?? {}

  const localiser = async () => {
    setRecherche(true)
    setErreurPosition(undefined)
    try {
      const position = await lirePosition()
      const options = { shouldDirty: true, shouldValidate: formulaire.formState.isSubmitted }
      formulaire.setValue('lieu.latitude', position.latitude, options)
      formulaire.setValue('lieu.longitude', position.longitude, options)
      formulaire.setValue('lieu.precision', position.precision, options)
    } catch (erreur) {
      setErreurPosition(erreur as ErreurPosition)
    } finally {
      setRecherche(false)
    }
  }

  const oublierPosition = () => {
    formulaire.setValue('lieu.latitude', null)
    formulaire.setValue('lieu.longitude', null)
    formulaire.setValue('lieu.precision', null)
  }

  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">Lieu d’intervention</legend>

      {latitude !== null && longitude !== null ? (
        <div className="flex items-start gap-3 rounded-md border bg-muted/50 p-3 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <div className="flex-1 space-y-1">
            <p className="font-medium">Position enregistrée</p>
            <p className="text-muted-foreground">
              {precision !== null && `Précision : ${precision} m · `}
              <a href={lienCarte(latitude, longitude)} target="_blank" rel="noreferrer" className="underline">
                Vérifier sur la carte
              </a>
            </p>
          </div>
          <Bouton variante="discret" taille="petite" onClick={oublierPosition}>
            Retirer
          </Bouton>
        </div>
      ) : (
        <Bouton variante="contour" onClick={() => void localiser()} disabled={recherche} className="w-full">
          <LocateFixed className="size-4" aria-hidden />
          {recherche ? 'Recherche de la position…' : 'Utiliser ma position actuelle'}
        </Bouton>
      )}
      {erreurPosition && <Alerte>{MESSAGES_POSITION[erreurPosition]}</Alerte>}

      <Champ
        libelle="Adresse ou repères"
        aide="Quartier, rue, immeuble, étage, repère connu…"
        autoComplete="street-address"
        erreur={erreurs.adresse?.message}
        {...formulaire.register('lieu.adresse')}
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
    </fieldset>
  )
}
