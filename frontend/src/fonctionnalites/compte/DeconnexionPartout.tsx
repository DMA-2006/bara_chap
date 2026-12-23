/**
 * « Se déconnecter de tous les appareils » (section Sécurité de Mon compte) : une feuille de
 * confirmation, puis POST /auth/deconnexion-partout et l'oubli du compte sur cet appareil, comme
 * la déconnexion ordinaire. Le jeton est déjà fermé côté serveur : pas de second appel.
 */
import { Devices } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Feuille } from '@/composants/ui/feuille'
import { LigneListe } from '@/composants/ui/liste-groupee'
import { oublierCompte } from '@/lib/deconnexion'
import { useEnvois } from '@/lib/reseau'

import { deconnecterPartout } from './securite'

export function LigneDeconnexionPartout() {
  const router = useRouter()
  const [ouverte, setOuverte] = useState(false)
  const enAttente = useEnvois().filter((envoi) => envoi.etat === 'en_attente').length

  const envoi = useMutation({
    mutationFn: deconnecterPartout,
    onSuccess: async () => {
      await oublierCompte()
      await router.navigate({ to: '/' })
    },
  })

  const fermer = () => {
    if (envoi.isPending) return
    envoi.reset()
    setOuverte(false)
  }

  return (
    <>
      <LigneListe
        icone={Devices}
        teinte="rouge"
        titre="Se déconnecter de tous les appareils"
        onClick={() => setOuverte(true)}
      />
      <Feuille
        ouverte={ouverte}
        surFermeture={fermer}
        titre="Tous les appareils ?"
        description={
          enAttente > 0
            ? `Toutes vos sessions seront fermées, ici aussi. ${enAttente} envoi(s) en attente seront perdus.`
            : 'Toutes vos sessions seront fermées, ici aussi. Il faudra vous reconnecter.'
        }
        pied={
          <div className="grid grid-cols-2 gap-2">
            <Bouton variante="contour" onClick={fermer} disabled={envoi.isPending}>
              Annuler
            </Bouton>
            <Bouton variante="danger" onClick={() => envoi.mutate()} disabled={envoi.isPending}>
              {envoi.isPending ? 'Un instant…' : 'Déconnecter'}
            </Bouton>
          </div>
        }
      >
        {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      </Feuille>
    </>
  )
}
