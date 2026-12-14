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

/**
 * En développement, le back envoie les e-mails à Mailpit (docker compose du back) : sans cette
 * indication, on attend un message qui n'arrivera jamais dans sa vraie boîte.
 */
const BOITE_DE_DEVELOPPEMENT = import.meta.env.DEV ? 'http://127.0.0.1:8026' : undefined
// Depuis un téléphone, 127.0.0.1 désigne le téléphone : la boîte se lit sur l'ordinateur.
const surCetOrdinateur = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

export function CodeEnvoye({ email }: { email: string }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Nous avons envoyé un code à 6 chiffres à <strong className="text-foreground">{email}</strong>. Il reste valable
        5&nbsp;minutes.
      </p>
      {BOITE_DE_DEVELOPPEMENT && (
        <Alerte ton="info">
          En local, aucun e-mail ne part vraiment : le code arrive dans la boîte de test{' '}
          {surCetOrdinateur() ? (
            <a className="font-medium underline" href={BOITE_DE_DEVELOPPEMENT} target="_blank" rel="noreferrer">
              127.0.0.1:8026
            </a>
          ) : (
            <strong>127.0.0.1:8026, à ouvrir sur l’ordinateur qui fait tourner BARA’CHAP</strong>
          )}
          .
        </Alerte>
      )}
    </div>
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
      {renvoi.isSuccess && attente > 0 && <p className="text-sm text-emerald-700">Nouveau code envoyé.</p>}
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
