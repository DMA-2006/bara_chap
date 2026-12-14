/**
 * Consulter un réparateur : lui demander son prix pour cette panne.
 *
 * Le texte qu'il lira est rédigé par BARA'CHAP : la description du client n'est jamais
 * transmise telle quelle (ni coordonnées, ni prix). Les fichiers partagés sont choisis.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { CLE_DEMANDES, METIERS, requetePieces } from '@/api/demandes'
import { consulter, type DemandeInterne, requeteReparateurs, trierParProximite } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'

import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { type DistanceConnue, libelleDistance } from './carte'
import { AvatarPrestataire } from './reseau/AvatarPrestataire'

export function ConsulterReparateur({
  demande,
  dejaConsultes,
  surFin,
  reparateurInitial,
  interesses = new Set<string>(),
  distances,
}: {
  demande: DemandeInterne
  dejaConsultes: ReadonlySet<string>
  surFin: () => void
  /** Choisi d'avance : le prestataire intéressé que l'équipe a voulu consulter. */
  reparateurInitial?: string | undefined
  /** Ceux qui ont dit « Je suis intéressé » : en tête de liste, avec une pastille. */
  interesses?: ReadonlySet<string>
  /** Distance jusqu'au lieu, quand elle est connue (id → distance). */
  distances?: ReadonlyMap<string, DistanceConnue> | undefined
}) {
  const clientRequetes = useQueryClient()
  const { data: reparateurs = [], isPending } = useQuery(requeteReparateurs(demande.categorie))
  const { data: pieces = [] } = useQuery(requetePieces(demande.id))
  const [reparateurId, setReparateurId] = useState<string | undefined>(reparateurInitial)
  const carte = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reparateurInitial) carte.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [reparateurInitial])
  const [texte, setTexte] = useState(
    `${METIERS[demande.categorie]} à ${COMMUNES[demande.commune]}.\n\n${demande.description}`,
  )
  const [partages, setPartages] = useState<ReadonlySet<string>>(new Set())

  const candidats = trierParProximite(reparateurs, demande.commune)
    .filter((r) => !dejaConsultes.has(r.id))
    .sort((a, b) => Number(interesses.has(b.id)) - Number(interesses.has(a.id)))
  const partageables = pieces.filter((piece) => piece.phase === 'demande' || piece.phase === 'message')

  const envoi = useMutation({
    mutationFn: () =>
      consulter(demande.id, {
        reparateur_id: reparateurId!,
        description: texte.trim(),
        piece_ids: [...partages],
      }),
    onSuccess: async () => {
      await clientRequetes.invalidateQueries({ queryKey: [...CLE_DEMANDES, demande.id] })
      surFin()
    },
  })

  const basculer = (id: string) =>
    setPartages((actuels) => {
      const suivants = new Set(actuels)
      if (suivants.has(id)) suivants.delete(id)
      else suivants.add(id)
      return suivants
    })

  return (
    <Carte ref={carte} className="scroll-mt-6 space-y-6 ring-1 ring-primary/20">
      <div className="space-y-1">
        <h3 className="text-[17px] font-bold">Consulter un réparateur</h3>
        <p className="text-sm text-muted-foreground">Il recevra la panne décrite ci-dessous et proposera son prix.</p>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold">Réparateur ({METIERS[demande.categorie]}, validé)</legend>
        {isPending && <Chargement lignes={2} />}
        {!isPending && candidats.length === 0 && (
          <Alerte ton="info">Aucun autre réparateur validé pour ce métier.</Alerte>
        )}
        <ul className="grid max-h-80 gap-2 overflow-y-auto p-0.5 sm:grid-cols-2">
          {candidats.map((reparateur) => {
            const proche = reparateur.communes.includes(demande.commune)
            return (
              <li key={reparateur.id}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl p-3 text-sm ring-inset transition-all duration-150 has-focus-visible:ring-2 has-focus-visible:ring-ring',
                    reparateurId === reparateur.id
                      ? 'bg-card ring-2 ring-primary'
                      : 'bg-card ring-1 ring-border hover:bg-muted/60',
                  )}
                >
                  <input
                    type="radio"
                    name="reparateur"
                    className="sr-only"
                    checked={reparateurId === reparateur.id}
                    onChange={() => setReparateurId(reparateur.id)}
                  />
                  <AvatarPrestataire id={reparateur.id} nom={reparateur.nom} aPhoto={reparateur.a_une_photo} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{reparateur.nom}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {reparateur.communes.map((c) => COMMUNES[c]).join(', ')}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {interesses.has(reparateur.id) && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white">
                          Intéressé
                        </span>
                      )}
                      {distances?.has(reparateur.id) && (
                        <span className="rounded-full bg-info/12 px-2 py-0.5 text-[11px] font-semibold text-info-fonce">
                          {libelleDistance(distances.get(reparateur.id)!)}
                        </span>
                      )}
                      {proche && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground/80">
                          Dans la commune
                        </span>
                      )}
                      {reparateur.score_interne !== null && (
                        <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          Note {reparateur.score_interne}
                        </span>
                      )}
                    </span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>

      <ZoneTexte
        libelle="Ce que le réparateur lira"
        aide="Rédigé par BARA’CHAP : ni nom, ni téléphone, ni adresse du client, ni prix."
        rows={6}
        maxLength={2000}
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
      />

      {partageables.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Fichiers du client à lui montrer</legend>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {partageables.map((piece) => (
              <li key={piece.id} className="space-y-1">
                <VignettePiece piece={piece} />
                <label className="flex items-center gap-1.5 text-xs font-medium">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={partages.has(piece.id)}
                    onChange={() => basculer(piece.id)}
                  />
                  Partager
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton onClick={() => envoi.mutate()} disabled={!reparateurId || !texte.trim() || envoi.isPending}>
          {envoi.isPending ? 'Envoi…' : 'Demander son prix'}
        </Bouton>
        <Bouton variante="discret" onClick={surFin}>
          Annuler
        </Bouton>
      </div>
    </Carte>
  )
}
