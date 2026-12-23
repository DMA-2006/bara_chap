/**
 * La carte de recherche sous le héros : un service, un lieu, « Chercher ». Deux listes natives
 * (la roue du téléphone, simple et accessible) habillées en lignes iOS, et « Près de moi » qui
 * ouvre le radar. Sur ordinateur, une seule barre.
 */
import { CaretDown, Crosshair, MagnifyingGlass, MapPin, Wrench } from '@phosphor-icons/react'
import { Link, useNavigate } from '@tanstack/react-router'
import { type ReactNode, useId, useState } from 'react'

import { type Metier, METIERS } from '@/api/demandes'
import type { Commune } from '@/api/types'
import { TuileIcone } from '@/composants/TuileIcone'
import type { Teinte } from '@/composants/teintes'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { libelleCommune } from '@/lib/geo/useCommuneProche'
import { cn } from '@/lib/utils'

import { useCibles } from './cibles'
import { LIEUX, TOUS_LES_METIERS } from './contenu'

function Selecteur({
  libelle,
  icone,
  teinte,
  valeur,
  surChoix,
  children,
}: {
  libelle: string
  icone: typeof Wrench
  teinte: Teinte
  valeur: string
  surChoix: (valeur: string) => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className="relative flex min-h-[60px] min-w-0 items-center gap-3 rounded-[18px] px-3 transition-colors focus-within:bg-muted/70 hover:bg-muted/50">
      <TuileIcone icone={icone} teinte={teinte} taille="sm" />
      <span className="min-w-0 flex-1">
        <label htmlFor={id} className="block text-[12px] font-semibold text-muted-foreground">
          {libelle}
        </label>
        <select
          id={id}
          value={valeur}
          onChange={(e) => surChoix(e.target.value)}
          className="-mt-0.5 block w-full cursor-pointer appearance-none truncate bg-transparent pr-6 text-[16px] font-bold text-foreground outline-none"
        >
          {children}
        </select>
      </span>
      <CaretDown weight="bold" className="pointer-events-none size-4 shrink-0 text-muted-foreground" aria-hidden />
    </div>
  )
}

export function CarteRecherche() {
  const { rechercher, pres } = useCibles()
  const naviguer = useNavigate()
  const [metier, setMetier] = useState<Metier | ''>('')
  const [commune, setCommune] = useState<Commune | ''>('')

  return (
    <section aria-label="Rechercher un pro" className="relative z-10 -mt-9 px-6 sm:-mt-12 sm:px-12">
      <form
        className="mx-auto grid max-w-4xl gap-1 rounded-[26px] bg-card p-2 shadow-[0_18px_40px_-18px_rgb(80_20_10/0.35)] ring-1 ring-black/[0.04] lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)_auto] lg:items-center lg:gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          const cible = rechercher({ metier: metier || undefined, commune: commune || undefined })
          cible.onClick?.()
          void naviguer(cible.lien)
        }}
      >
        <Selecteur
          libelle="Service"
          icone={Wrench}
          teinte="bleu"
          valeur={metier}
          surChoix={(v) => setMetier(v as Metier | '')}
        >
          <option value="">Tous les services</option>
          {TOUS_LES_METIERS.map((m) => (
            <option key={m} value={m}>
              {METIERS[m]}
            </option>
          ))}
        </Selecteur>
        <span aria-hidden className="mx-3 h-px bg-border lg:mx-0 lg:h-9 lg:w-px" />
        <Selecteur
          libelle="Où ?"
          icone={MapPin}
          teinte="rouge"
          valeur={commune}
          surChoix={(v) => setCommune(v as Commune | '')}
        >
          <option value="">Partout</option>
          <optgroup label="Grand Abidjan">
            {LIEUX.abidjan.map((c) => (
              <option key={c} value={c}>
                {libelleCommune(c)}
              </option>
            ))}
          </optgroup>
          <optgroup label="Intérieur">
            {LIEUX.interieur.map((c) => (
              <option key={c} value={c}>
                {libelleCommune(c)}
              </option>
            ))}
          </optgroup>
        </Selecteur>
        <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2 lg:mt-0">
          <button
            type="submit"
            className={cn(variantesBouton({ taille: 'grande' }), 'accueil-bouton-marque h-[54px] shadow-rouge lg:px-7')}
          >
            <MagnifyingGlass weight="bold" className="size-5" aria-hidden />
            Chercher
          </button>
          <Link
            {...pres.lien}
            onClick={pres.onClick}
            className={cn(
              variantesBouton({ variante: 'doux', taille: 'grande' }),
              'h-[54px] gap-1.5 px-4 text-[15px] lg:px-5',
            )}
          >
            <Crosshair weight="bold" className="size-5" aria-hidden />
            <span className="max-[359px]:sr-only">Près de moi</span>
          </Link>
        </div>
      </form>
    </section>
  )
}
