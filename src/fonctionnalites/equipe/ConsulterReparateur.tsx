/**
 * Consulter un réparateur : lui demander son prix pour cette panne.
 *
 * Le texte qu'il lira est rédigé par BARA'CHAP : la description du client n'est jamais
 * transmise telle quelle (ni coordonnées, ni prix). Les fichiers partagés sont choisis.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { CLE_DEMANDES, METIERS, requetePieces } from '@/api/demandes'
import { consulter, type DemandeInterne, requeteReparateurs, trierParProximite } from '@/api/equipe'
import { messageErreur } from '@/api/erreurs'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ZoneTexte } from '@/composants/ui/zone-texte'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

export function ConsulterReparateur({
  demande,
  dejaConsultes,
  surFin,
}: {
  demande: DemandeInterne
  dejaConsultes: ReadonlySet<string>
  surFin: () => void
}) {
  const clientRequetes = useQueryClient()
  const { data: reparateurs = [], isPending } = useQuery(requeteReparateurs(demande.categorie))
  const { data: pieces = [] } = useQuery(requetePieces(demande.id))
  const [reparateurId, setReparateurId] = useState<string>()
  const [texte, setTexte] = useState(
    `${METIERS[demande.categorie]} à ${COMMUNES[demande.commune]}.\n\n${demande.description}`,
  )
  const [partages, setPartages] = useState<ReadonlySet<string>>(new Set())

  const candidats = trierParProximite(reparateurs, demande.commune).filter((r) => !dejaConsultes.has(r.id))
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
    <div className="space-y-5 rounded-lg border bg-background p-4">
      <h3 className="font-semibold">Consulter un réparateur</h3>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Réparateur ({METIERS[demande.categorie]}, validé)</legend>
        {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {!isPending && candidats.length === 0 && (
          <Alerte ton="info">Aucun autre réparateur validé pour ce métier.</Alerte>
        )}
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {candidats.map((reparateur) => {
            const proche = reparateur.communes.includes(demande.commune)
            return (
              <li key={reparateur.id}>
                <label
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-md border p-2 text-sm',
                    reparateurId === reparateur.id ? 'border-primary bg-primary/5' : 'hover:bg-muted',
                  )}
                >
                  <input
                    type="radio"
                    name="reparateur"
                    className="accent-primary"
                    checked={reparateurId === reparateur.id}
                    onChange={() => setReparateurId(reparateur.id)}
                  />
                  <span className="flex-1">
                    <span className="font-medium">{reparateur.nom}</span>
                    <span className="block text-xs text-muted-foreground">
                      {reparateur.communes.map((c) => COMMUNES[c]).join(', ')}
                    </span>
                  </span>
                  {proche && <span className="text-xs text-emerald-700">Dans la commune</span>}
                  {reparateur.score_interne !== null && (
                    <span className="text-xs text-muted-foreground">Note {reparateur.score_interne}</span>
                  )}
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
          <legend className="mb-1 text-sm font-medium">Fichiers du client à lui montrer</legend>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
            {partageables.map((piece) => (
              <li key={piece.id} className="space-y-1">
                <VignettePiece piece={piece} />
                <label className="flex items-center gap-1 text-xs">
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
      <div className="flex gap-2">
        <Bouton onClick={() => envoi.mutate()} disabled={!reparateurId || !texte.trim() || envoi.isPending}>
          {envoi.isPending ? 'Envoi…' : 'Demander son prix'}
        </Bouton>
        <Bouton variante="discret" onClick={surFin}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}
