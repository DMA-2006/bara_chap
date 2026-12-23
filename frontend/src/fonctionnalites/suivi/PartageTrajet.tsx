/**
 * « Je pars » : le réparateur partage sa position pendant le trajet. Le client voit alors sur
 * une carte où il est et à quelle distance. Un toucher pour commencer, un pour arrêter ; le
 * partage s'arrête de lui-même quand les travaux commencent.
 *
 * La position suit le téléphone (`usePosition({ suivre })`) et part au serveur au plus toutes
 * les 15 s, et au moins à ce rythme même immobile (sinon le client lirait « signal perdu »).
 */
import { NavigationArrow, StopCircle } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import {
  arreterTrajet,
  cleMonTrajet,
  ENVOI_MS,
  enRoute,
  ilYA,
  type NouvellePosition,
  partagerPosition,
  requeteMonTrajet,
} from '@/api/suivi'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { type EtatPosition, usePosition } from '@/lib/geo/usePosition'

const versEnvoi = (etat: EtatPosition): NouvellePosition | null =>
  etat.statut === 'ok' && etat.source === 'gps'
    ? { latitude: etat.lat, longitude: etat.lng, precision_m: etat.precision_m }
    : null

export function PartageTrajet({ missionId }: { missionId: string }) {
  const clientRequetes = useQueryClient()
  const { data: suivi } = useQuery(requeteMonTrajet(missionId))
  const actif = enRoute(suivi)
  const { etat, demander } = usePosition({ suivre: actif })
  const [refus, setRefus] = useState<string>()

  const enregistrer = (s: NonNullable<typeof suivi>) => clientRequetes.setQueryData(cleMonTrajet(missionId), s)
  const envoi = useMutation({
    mutationFn: (position: NouvellePosition) => partagerPosition(missionId, position),
    onSuccess: enregistrer,
    // Travaux commencés ou mission retirée : le serveur a refusé, on relit son état.
    onError: () => void clientRequetes.invalidateQueries({ queryKey: cleMonTrajet(missionId) }),
  })
  const arret = useMutation({ mutationFn: () => arreterTrajet(missionId), onSuccess: enregistrer })

  // La dernière position, lue par la minuterie sans la relancer à chaque pas.
  const position = useRef<NouvellePosition | null>(null)
  useEffect(() => {
    position.current = versEnvoi(etat)
  }, [etat])
  const dernierEnvoi = useRef(0)
  const envoyer = envoi.mutate
  useEffect(() => {
    if (!actif) return
    const tic = () => {
      const p = position.current
      if (!p || Date.now() - dernierEnvoi.current < ENVOI_MS - 500) return
      dernierEnvoi.current = Date.now()
      envoyer(p)
    }
    tic()
    const minuterie = window.setInterval(tic, 2_000)
    return () => window.clearInterval(minuterie)
  }, [actif, envoyer])

  const partir = async () => {
    setRefus(undefined)
    const lu = await demander()
    const p = versEnvoi(lu)
    if (!p) {
      setRefus(
        lu.statut === 'refusee'
          ? 'La position est bloquée : autorisez-la dans les réglages du navigateur.'
          : 'Position introuvable. Sortez à découvert puis réessayez.',
      )
      return
    }
    dernierEnvoi.current = Date.now()
    envoi.mutate(p)
  }

  if (suivi?.etat === 'arrive') return null

  return (
    <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
      {actif ? (
        <>
          <p className="flex items-center gap-2.5 font-semibold">
            <span aria-hidden className="relative flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-succes opacity-60" />
              <span className="relative inline-flex size-3 rounded-full bg-succes" />
            </span>
            Le client vous voit arriver
          </p>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {suivi?.maj_le ? `Position envoyée ${ilYA(suivi.maj_le)}` : 'Envoi de la position…'}. Gardez cette page
            ouverte pendant le trajet.
          </p>
          <Bouton variante="contour" className="w-full" disabled={arret.isPending} onClick={() => arret.mutate()}>
            <StopCircle className="size-5" weight="bold" aria-hidden /> Arrêter le partage
          </Bouton>
        </>
      ) : (
        <>
          <Bouton
            taille="grande"
            className="w-full"
            disabled={envoi.isPending || etat.statut === 'demande'}
            onClick={() => void partir()}
          >
            <NavigationArrow className="size-5" weight="fill" aria-hidden />
            {envoi.isPending || etat.statut === 'demande' ? 'On vous localise…' : 'Je pars chez le client'}
          </Bouton>
          <p className="text-center text-[13px] text-muted-foreground">
            Le client voit votre position et la distance pendant le trajet, plus rien après votre arrivée.
          </p>
        </>
      )}
      {refus && <Alerte>{refus}</Alerte>}
      {envoi.isError && !actif && <Alerte>{messageErreur(envoi.error)}</Alerte>}
    </div>
  )
}
