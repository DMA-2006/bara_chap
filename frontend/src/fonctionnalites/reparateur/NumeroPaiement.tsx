/**
 * Changer le numéro Mobile Money où arrivent les gains. Action sensible : le code secret est
 * demandé si le compte en a un (403 `code_secret_requis` / `code_secret_invalide`,
 * 429 `code_secret_bloque` après 5 erreurs).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { DeviceMobile, LockKey } from '@phosphor-icons/react'
import { useState } from 'react'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import { changerNumeroPaiement } from '@/api/profil-prestataire'
import { CLE_REPARATEUR } from '@/api/reparateur'
import type { MonCompte } from '@/api/types'
import { RangeeOperateurs } from '@/composants/Operateurs'
import { FeuilleCodeSecret } from '@/composants/PaveCodeSecret'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { formaterTelephone } from '@/lib/formats'
import { normaliserTelephone } from '@/lib/validation'

const CODES_PAVE = new Set(['code_secret_requis', 'code_secret_invalide', 'code_secret_bloque'])

export function NumeroPaiement({ moi }: { moi: MonCompte }) {
  const clientRequetes = useQueryClient()
  const actuel = moi.reparateur?.numero_paiement ?? ''
  const [saisie, setSaisie] = useState('')
  const [touche, setTouche] = useState(false)
  const [paveOuvert, setPaveOuvert] = useState(false)
  const numero = normaliserTelephone(saisie)
  const identique = numero !== null && numero === actuel

  const changement = useMutation({
    mutationFn: (code?: string) => changerNumeroPaiement(numero ?? '', code),
    onSuccess: async () => {
      setPaveOuvert(false)
      setSaisie('')
      setTouche(false)
      await Promise.all([
        clientRequetes.invalidateQueries({ queryKey: requeteMoi.queryKey }),
        clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR }),
      ])
    },
    onError: (erreur) => {
      // Le back exige un code que le front ne savait pas défini : on ouvre le pavé.
      if (erreur instanceof ErreurApi && erreur.code === 'code_secret_requis') setPaveOuvert(true)
    },
  })

  const erreur = changement.error
  const erreurPave = erreur instanceof ErreurApi && CODES_PAVE.has(erreur.code) ? erreur : null
  const bloque = erreur instanceof ErreurApi && erreur.code === 'code_secret_bloque'

  function valider() {
    setTouche(true)
    if (!numero || identique) return
    changement.reset()
    if (moi.a_code_secret) setPaveOuvert(true)
    else changement.mutate(undefined)
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <EnTetePage
        titre="Numéro Mobile Money"
        sousTitre="Le numéro où BARA’CHAP vous verse vos gains."
        retour={{ to: '/reparateur/profil', libelle: 'Mon profil' }}
      />

      <Carte className="flex items-center gap-4">
        <TuileIcone icone={DeviceMobile} teinte="vert" taille="md" />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Numéro actuel</p>
          <p className="text-lg font-bold tabular-nums">{actuel ? formaterTelephone(actuel) : '—'}</p>
        </div>
      </Carte>

      {changement.isSuccess && (
        <Alerte ton="succes">Numéro changé. Vos prochains paiements arriveront sur ce numéro.</Alerte>
      )}

      <Carte className="space-y-5">
        <RangeeOperateurs titre="Recevez vos gains sur" />
        <Champ
          libelle="Nouveau numéro"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07 00 00 00 00"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onBlur={() => setTouche(true)}
          erreur={
            touche && saisie && !numero
              ? 'Numéro de mobile ivoirien attendu, par exemple 07 00 00 00 00'
              : touche && identique
                ? 'C’est déjà votre numéro actuel'
                : undefined
          }
          aide="Un numéro à votre nom."
        />
        {moi.a_code_secret && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LockKey className="size-4 shrink-0" aria-hidden /> Votre code secret vous sera demandé pour confirmer.
          </p>
        )}
        {erreur && !erreurPave && <Alerte>{messageErreur(erreur)}</Alerte>}
        {bloque && !paveOuvert && <Alerte>{messageErreur(erreur)}</Alerte>}
        <Bouton
          className="w-full"
          taille="grande"
          onClick={valider}
          disabled={changement.isPending || !saisie || (touche && (!numero || identique))}
        >
          Changer de numéro
        </Bouton>
      </Carte>

      <FeuilleCodeSecret
        ouvert={paveOuvert}
        onFermer={() => setPaveOuvert(false)}
        titre="Confirmez avec votre code secret"
        sousTitre={numero ? `Nouveau numéro : ${formaterTelephone(numero)}` : undefined}
        onValider={(code) => changement.mutateAsync(code)}
        erreur={erreurPave && erreurPave.code !== 'code_secret_requis' ? erreurPave.message : undefined}
        chargement={changement.isPending}
        bloque={bloque}
      />
    </div>
  )
}
