import type { FieldErrors, UseFormRegister } from 'react-hook-form'

import { ChampMotDePasse } from '@/composants/ui/champ-mot-de-passe'

type AvecMotDePasse = { mot_de_passe: string; confirmation: string }

/** Le nouveau mot de passe et sa confirmation, dans un formulaire react-hook-form. */
export function ChoixMotDePasse<T extends AvecMotDePasse>({
  register,
  erreurs,
  libelle = 'Mot de passe',
}: {
  register: UseFormRegister<T>
  erreurs: FieldErrors<T>
  libelle?: string
}) {
  // Les deux noms existent dans T : la contrainte du type le garantit.
  const enregistrer = register as unknown as UseFormRegister<AvecMotDePasse>
  const messages = erreurs as FieldErrors<AvecMotDePasse>
  return (
    <>
      <ChampMotDePasse
        libelle={libelle}
        autoComplete="new-password"
        aide="8 caractères au moins, dont une lettre et un chiffre"
        erreur={messages.mot_de_passe?.message}
        {...enregistrer('mot_de_passe')}
      />
      <ChampMotDePasse
        libelle="Confirmez le mot de passe"
        autoComplete="new-password"
        erreur={messages.confirmation?.message}
        {...enregistrer('confirmation')}
      />
    </>
  )
}
