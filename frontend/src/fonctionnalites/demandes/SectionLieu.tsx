/**
 * Le lieu d'intervention d'une demande : la carte intégrée (épingle rouge), le Plus Code,
 * le quartier et le repère, le contact sur place. Aucun lien vers une autre application :
 * tout se voit ici. Modifiable tant que le pro n'est pas passé.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { MapPin, Signpost, User } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { envoyerLieu, peutChangerLieu, requeteLieu, type Statut } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { CarteIntegree } from '@/composants/carte/CarteIntegree'
import { EtiquettePlusCode } from '@/composants/carte/EtiquettePlusCode'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Rubrique } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import type { Envoi } from '@/lib/file-envoi'
import { formaterTelephone } from '@/lib/formats'
import { COMMUNES } from '@/lib/validation'

import { ChampsLieu } from './ChampsLieu'
import { EnvoisEnAttente } from './EnvoisEnAttente'
import { decouperAdresse, lieuVide, schemaLieu, versLieu } from './lieu'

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
  const { data: lieu, isPending, isError, error } = useQuery(requeteLieu(demandeId))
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
            ...decouperAdresse(lieu.adresse),
            latitude: lieu.latitude,
            longitude: lieu.longitude,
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

  if (edition) {
    return (
      <Rubrique titre="Où ?">
        <form onSubmit={(e) => void enregistrer(e)} noValidate className="space-y-4">
          <ChampsLieu formulaire={formulaire} />
          <div className="flex gap-2">
            <Bouton type="submit" className="flex-1">
              Enregistrer
            </Bouton>
            <Bouton variante="contour" onClick={() => setEdition(false)}>
              Annuler
            </Bouton>
          </div>
        </form>
      </Rubrique>
    )
  }

  // Sans réponse du back, ne pas prétendre que le lieu manque.
  if (!lieu) {
    return (
      <Rubrique titre="Où ?">
        {isPending && !isError ? <Chargement lignes={1} /> : <Alerte>{messageErreur(error)}</Alerte>}
        <EnvoisEnAttente envois={envois} />
      </Rubrique>
    )
  }

  const point =
    lieu.latitude !== null && lieu.longitude !== null ? { latitude: lieu.latitude, longitude: lieu.longitude } : null
  const commune = COMMUNES[lieu.commune].replace(/^Abidjan · /, '')
  const { quartier, repere } = decouperAdresse(lieu.adresse)
  const connu = point || lieu.adresse || lieu.contact_nom

  return (
    <Rubrique titre="Où ?">
      <div className="space-y-3">
        {point ? (
          <div className="space-y-2">
            <CarteIntegree
              marqueurs={[{ id: 'lieu', genre: 'epingle', point, libelle: 'Lieu de l’intervention' }]}
              centre={point}
              zoom={16}
              hauteur={220}
              libelle="Carte du lieu de l’intervention"
              className="overflow-hidden rounded-2xl shadow-carte"
            />
            <EtiquettePlusCode point={point} commune={commune} />
          </div>
        ) : null}

        {connu ? (
          <ListeGroupee>
            <LigneListe
              icone={MapPin}
              teinte="rouge"
              titre={quartier || commune}
              sousTitre={quartier ? commune : undefined}
            />
            {repere && <LigneListe icone={Signpost} teinte="orange" titre={repere} sousTitre="Repère" />}
            {lieu.contact_nom && (
              <LigneListe
                icone={User}
                teinte="indigo"
                titre={lieu.contact_nom}
                sousTitre={lieu.contact_telephone ? formaterTelephone(lieu.contact_telephone) : 'Sur place'}
              />
            )}
          </ListeGroupee>
        ) : (
          <ListeGroupee>
            <LigneListe
              icone={MapPin}
              teinte="jaune"
              titre="Lieu pas encore indiqué"
              sousTitre="Utile avant la venue du pro"
            />
          </ListeGroupee>
        )}

        <EnvoisEnAttente envois={envois} />
        {peutChangerLieu(statut) && (
          <Bouton variante="doux" className="w-full" onClick={ouvrir}>
            {connu ? 'Modifier le lieu' : 'Indiquer le lieu'}
          </Bouton>
        )}
      </div>
    </Rubrique>
  )
}
