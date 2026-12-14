/**
 * Les codes à 6 chiffres envoyés par e-mail : vérifier l'adresse à l'inscription,
 * choisir un nouveau mot de passe quand on l'a oublié.
 */
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { api, exiger } from '@/api/client'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'

export function CodeEnvoye({ email }: { email: string }) {
  return (
    <p className="text-[15px] leading-relaxed text-muted-foreground">
      Code à 6 chiffres envoyé à <strong className="break-words text-foreground">{email}</strong>, valable 5&nbsp;min.
      Pas reçu ? Regardez dans les indésirables.
    </p>
  )
}

/** Le back refuse un nouveau code avant 60 s : le bouton attend la même durée. */
const DELAI_RENVOI_SECONDES = 60

export function RenvoiCode({ email }: { email: string }) {
  const [attente, setAttente] = useState(DELAI_RENVOI_SECONDES)
  useEffect(() => {
    if (attente <= 0) return
    const minuterie = window.setTimeout(() => setAttente((s) => s - 1), 1000)
    return () => window.clearTimeout(minuterie)
  }, [attente])
  const renvoi = useMutation({
    mutationFn: () => exiger(api.POST('/api/v1/auth/code', { body: { email } })),
    onSuccess: () => setAttente(DELAI_RENVOI_SECONDES),
  })

  return (
    <div className="space-y-2 text-center">
      {renvoi.isSuccess && attente > 0 && <p className="text-sm font-medium text-succes-fonce">Nouveau code envoyé.</p>}
      {renvoi.isError && <Alerte>{messageErreur(renvoi.error)}</Alerte>}
      <Bouton
        variante="discret"
        className="w-full"
        onClick={() => renvoi.mutate()}
        disabled={attente > 0 || renvoi.isPending}
      >
        {attente > 0 ? `Renvoyer le code dans ${attente} s` : renvoi.isPending ? 'Envoi…' : 'Renvoyer le code'}
      </Bouton>
    </div>
  )
}
