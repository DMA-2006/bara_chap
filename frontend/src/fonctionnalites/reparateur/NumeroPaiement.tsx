/**
 * Où arrivent les gains : l'application (Wave, Orange Money…) et le numéro. Trois gestes :
 * toucher une application, vérifier le numéro (déjà rempli), enregistrer. Action sensible : le
 * code secret est demandé si le compte en a un (403 `code_secret_requis` / `code_secret_invalide`,
 * 429 `code_secret_bloque` après 5 erreurs).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle, LockKey } from '@phosphor-icons/react'
import { useState } from 'react'

import { ErreurApi, messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import { MOYENS_PAIEMENT } from '@/api/paiements'
import { changerNumeroPaiement } from '@/api/profil-prestataire'
import { CLE_REPARATEUR } from '@/api/reparateur'
import type { MonCompte } from '@/api/types'
import { ChoixOperateur, LogoOperateur, type MoyenMobile } from '@/composants/Operateurs'
import { FeuilleCodeSecret } from '@/composants/PaveCodeSecret'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { operateurProbable } from '@/fonctionnalites/finances/operateurs'
import { formaterTelephone } from '@/lib/formats'
import { normaliserTelephone } from '@/lib/validation'

const CODES_PAVE = new Set(['code_secret_requis', 'code_secret_invalide', 'code_secret_bloque'])

const MOBILES = new Set<string>(['wave', 'orange_money', 'mtn_money', 'moov_money'])
const estMobile = (moyen: string | null): moyen is MoyenMobile => moyen !== null && MOBILES.has(moyen)

export function NumeroPaiement({ moi }: { moi: MonCompte }) {
  const clientRequetes = useQueryClient()
  const actuel = moi.reparateur?.numero_paiement ?? ''
  const moyenActuel = moi.reparateur?.moyen_paiement ?? null
  const [saisie, setSaisie] = useState(actuel ? formaterTelephone(actuel) : '')
  const [moyen, setMoyen] = useState<MoyenMobile | null>(moyenActuel)
  const [touche, setTouche] = useState(false)
  const [paveOuvert, setPaveOuvert] = useState(false)
  const numero = normaliserTelephone(saisie)
  const probable = operateurProbable(saisie)
  const suggestion = estMobile(probable) ? probable : null
  const inchange = numero === actuel && moyen === moyenActuel
  // Le compte affiché : ce qui est enregistré, ou l'opérateur déduit du numéro à défaut.
  const affiche = moyenActuel ?? operateurProbable(actuel)

  const changement = useMutation({
    mutationFn: (code?: string) => changerNumeroPaiement(numero ?? '', code, moyen),
    onSuccess: async () => {
      setPaveOuvert(false)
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
  const erreurNumero = touche && saisie && !numero ? 'Numéro ivoirien attendu, par exemple 07 00 00 00 00' : undefined

  function valider() {
    setTouche(true)
    if (!numero || inchange) return
    changement.reset()
    if (moi.a_code_secret) setPaveOuvert(true)
    else changement.mutate(undefined)
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <EnTetePage
        titre="Mes paiements"
        sousTitre="Où BARA’CHAP vous verse votre argent."
        retour={{ to: '/reparateur/profil', libelle: 'Mon profil' }}
      />

      <Carte className="flex items-center gap-4 bg-gradient-to-br from-card to-muted/60">
        {affiche ? (
          <LogoOperateur moyen={affiche} className="size-14" />
        ) : (
          <span className="size-14 shrink-0 rounded-[24%] bg-muted" aria-hidden />
        )}
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Compte actuel</p>
          <p className="text-xl font-extrabold tracking-tight tabular-nums">
            {actuel ? formaterTelephone(actuel) : '—'}
          </p>
          <p className="text-sm text-muted-foreground">
            {moyenActuel ? MOYENS_PAIEMENT[moyenActuel] : 'Application non précisée'}
          </p>
        </div>
      </Carte>

      {changement.isSuccess && inchange && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-2xl bg-succes/12 px-4 py-3 text-sm font-medium text-succes-fonce"
        >
          <CheckCircle className="size-5 shrink-0" weight="fill" aria-hidden /> C’est enregistré. Vos prochains
          paiements arriveront ici.
        </p>
      )}

      <Carte className="space-y-6">
        <ChoixOperateur valeur={moyen} surChoix={setMoyen} suggestion={suggestion} />
        <Champ
          libelle="Numéro de ce compte"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="07 00 00 00 00"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onBlur={() => setTouche(true)}
          erreur={erreurNumero}
          aide="Un numéro à votre nom."
        />
        {moi.a_code_secret && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LockKey className="size-4 shrink-0" aria-hidden /> Votre code secret vous sera demandé.
          </p>
        )}
        {erreur && !erreurPave && <Alerte>{messageErreur(erreur)}</Alerte>}
        {bloque && !paveOuvert && <Alerte>{messageErreur(erreur)}</Alerte>}
        <Bouton
          className="w-full"
          taille="grande"
          onClick={valider}
          disabled={changement.isPending || !saisie || inchange || (touche && !numero)}
        >
          {inchange ? 'Rien à changer' : 'Enregistrer'}
        </Bouton>
      </Carte>

      <FeuilleCodeSecret
        ouvert={paveOuvert}
        onFermer={() => setPaveOuvert(false)}
        titre="Confirmez avec votre code secret"
        sousTitre={numero ? `${moyen ? `${MOYENS_PAIEMENT[moyen]} · ` : ''}${formaterTelephone(numero)}` : undefined}
        onValider={(code) => changement.mutateAsync(code)}
        erreur={erreurPave && erreurPave.code !== 'code_secret_requis' ? erreurPave.message : undefined}
        chargement={changement.isPending}
        bloque={bloque}
      />
    </div>
  )
}
