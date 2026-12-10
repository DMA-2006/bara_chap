import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { MapPin, Phone, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { envoyerLieu, peutChangerLieu, requeteLieu, type Statut } from '@/api/demandes'
import type { MonCompte } from '@/api/types'
import { Bouton } from '@/composants/ui/bouton'
import type { Envoi } from '@/lib/file-envoi'
import { formaterTelephone } from '@/lib/formats'
import { lienCarte } from '@/lib/position'
import { COMMUNES } from '@/lib/validation'

import { ChampsLieu } from './ChampsLieu'
import { lieuVide, schemaLieu, versLieu } from './lieu'
import { EnvoisEnAttente } from './EnvoisEnAttente'

const schemaFormulaire = z.object({ lieu: schemaLieu })

export function SectionLieu({
  demandeId,
  statut,
  moi,
  envois,
}: {
  demandeId: string
  statut: Statut
  moi: MonCompte
  envois: Envoi[]
}) {
  const { data: lieu } = useQuery(requeteLieu(demandeId))
  const [edition, setEdition] = useState(false)
  const formulaire = useForm<z.input<typeof schemaFormulaire>, unknown, z.output<typeof schemaFormulaire>>({
    resolver: zodResolver(schemaFormulaire),
  })

  const ouvrir = () => {
    const base = lieuVide({ nom: moi.utilisateur.nom, telephone: moi.utilisateur.telephone })
    formulaire.reset({
      lieu: lieu
        ? {
            ...base,
            latitude: lieu.latitude,
            longitude: lieu.longitude,
            adresse: lieu.adresse ?? '',
            contact_nom: lieu.contact_nom ?? base.contact_nom,
            contact_telephone: lieu.contact_telephone ?? base.contact_telephone,
          }
        : base,
    })
    setEdition(true)
  }

  const enregistrer = formulaire.handleSubmit(async ({ lieu: saisie }) => {
    await envoyerLieu(demandeId, versLieu(saisie))
    setEdition(false)
  })

  const connu = lieu && (lieu.latitude !== null || lieu.adresse || lieu.contact_nom)

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Lieu d’intervention</h2>
      {edition ? (
        <form
          onSubmit={(e) => void enregistrer(e)}
          noValidate
          className="space-y-4 rounded-lg border bg-background p-4"
        >
          <ChampsLieu formulaire={formulaire} />
          <div className="flex gap-2">
            <Bouton type="submit">Enregistrer</Bouton>
            <Bouton variante="discret" onClick={() => setEdition(false)}>
              Annuler
            </Bouton>
          </div>
        </form>
      ) : (
        <>
          {connu ? (
            <ul className="space-y-2 text-sm">
              <li className="flex gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  {lieu.adresse ?? COMMUNES[lieu.commune]}
                  {lieu.latitude !== null && lieu.longitude !== null && (
                    <>
                      {' · '}
                      <a
                        href={lienCarte(lieu.latitude, lieu.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        className="underline"
                      >
                        Voir sur la carte
                      </a>
                    </>
                  )}
                </span>
              </li>
              {lieu.contact_nom && (
                <li className="flex gap-2">
                  <User className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {lieu.contact_nom}
                </li>
              )}
              {lieu.contact_telephone && (
                <li className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  {formaterTelephone(lieu.contact_telephone)}
                </li>
              )}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Pas encore indiqué. Il sera nécessaire avant la venue du réparateur.
            </p>
          )}
          <EnvoisEnAttente envois={envois} />
          {peutChangerLieu(statut) && (
            <Bouton variante="contour" onClick={ouvrir}>
              {connu ? 'Modifier le lieu' : 'Indiquer le lieu'}
            </Bouton>
          )}
        </>
      )}
    </section>
  )
}
