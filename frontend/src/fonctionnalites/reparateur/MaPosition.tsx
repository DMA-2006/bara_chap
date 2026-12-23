/**
 * « Où travaillez-vous ? » : le prestataire pose sa position de travail (atelier, domicile) sur
 * la carte intégrée, au GPS ou en choisissant sa commune, puis l'enregistre (PUT /moi/position).
 * Les clients proches le trouvent en premier ; l'annuaire n'en publie qu'une version arrondie.
 * `InvitationPosition` le propose sur le tableau de bord tant qu'aucune position n'est donnée.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CaretRight, MapPin } from '@phosphor-icons/react'
import { useState } from 'react'

import { messageErreur } from '@/api/erreurs'
import { enregistrerMaPosition } from '@/api/geo'
import { CLE_OPPORTUNITES } from '@/api/opportunites'
import { requeteMonProfil } from '@/api/profil-prestataire'
import { CocheAnimee } from '@/composants/CocheAnimee'
import { ChoixPosition, type ChoixLieu } from '@/composants/carte/ChoixPosition'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte } from '@/composants/ui/carte'
import { Chargement } from '@/composants/ui/etat'
import { GrandTitre } from '@/composants/ui/grand-titre'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { usePosition } from '@/lib/geo/usePosition'
import { cn } from '@/lib/utils'

import { precisionDuChoix } from './proximite'

/** La carte d'invitation, sur le tableau de bord et les opportunités. */
export function InvitationPosition({ className }: { className?: string }) {
  return (
    <Link
      to="/reparateur/position"
      className={cn(
        'group flex items-center gap-3.5 rounded-2xl bg-card p-4 shadow-carte ring-2 ring-primary/15 transition-transform active:scale-[0.99] hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-ring',
        className,
      )}
    >
      <TuileIcone icone={MapPin} teinte="marque" taille="md" />
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-bold">Où travaillez-vous ?</span>
        <span className="block text-[13px] text-muted-foreground">Les clients proches vous trouvent en premier</span>
      </span>
      <CaretRight
        className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-0.5"
        weight="bold"
        aria-hidden
      />
    </Link>
  )
}

export function MaPosition() {
  const clientRequetes = useQueryClient()
  const { data: profil, isPending, error } = useQuery(requeteMonProfil)
  const { etat } = usePosition()
  const [choix, setChoix] = useState<ChoixLieu | null>(null)
  const enregistrement = useMutation({
    mutationFn: (lieu: ChoixLieu) =>
      enregistrerMaPosition({
        latitude: lieu.latitude,
        longitude: lieu.longitude,
        precision_m: precisionDuChoix(etat, lieu),
      }),
    onSuccess: (position) => {
      clientRequetes.setQueryData(requeteMonProfil.queryKey, (avant) => (avant ? { ...avant, position } : avant))
      void clientRequetes.invalidateQueries({ queryKey: CLE_OPPORTUNITES })
    },
  })
  const actuelle = profil?.position

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <GrandTitre
        titre="Où travaillez-vous ?"
        sousTitre="Les clients proches vous trouvent en premier."
        retour={{ to: '/reparateur', libelle: 'Accueil' }}
      />
      {isPending && <Chargement lignes={2} />}
      {!profil && error && <Alerte>{messageErreur(error)}</Alerte>}

      {profil && enregistrement.isSuccess && (
        <Carte className="flex flex-col items-center gap-3 text-center">
          <CocheAnimee />
          <p className="text-xl font-bold">Position enregistrée</p>
          <p className="text-[15px] text-muted-foreground">{enregistrement.data.libelle}</p>
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <Link to="/reparateur/opportunites" className={variantesBouton()}>
              Voir les besoins près de moi
            </Link>
            <Bouton variante="discret" onClick={() => enregistrement.reset()}>
              Modifier
            </Bouton>
          </div>
        </Carte>
      )}

      {profil && !enregistrement.isSuccess && (
        <>
          <ChoixPosition
            valeur={actuelle ? { latitude: actuelle.latitude, longitude: actuelle.longitude } : undefined}
            surChoix={setChoix}
            hauteur={320}
          />
          {actuelle && !choix && (
            <p className="px-1 text-[13px] text-muted-foreground">
              Position actuelle : <strong className="text-foreground">{actuelle.libelle}</strong>
            </p>
          )}
          {choix && choix.commune === null && (
            <Alerte ton="info">Cette position est hors de la Côte d’Ivoire. Déplacez l’épingle.</Alerte>
          )}
          {enregistrement.isError && <Alerte>{messageErreur(enregistrement.error)}</Alerte>}
          <Bouton
            taille="grande"
            className="w-full"
            disabled={!choix || choix.commune === null || enregistrement.isPending}
            onClick={() => choix && enregistrement.mutate(choix)}
          >
            {enregistrement.isPending ? 'Enregistrement…' : 'Enregistrer ma position'}
          </Bouton>
          <p className="px-1 text-center text-[13px] text-muted-foreground">
            Les clients ne voient jamais votre adresse exacte.
          </p>
        </>
      )}
    </div>
  )
}
