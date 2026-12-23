/**
 * Page d'accueil publique (direction v5) : un écran d'application plutôt qu'un site vitrine.
 * En-tête léger, héros sur le dégradé de la marque avec l'aperçu du radar, carte de recherche
 * (service + lieu), tuiles des communes et des villes, services en tuiles colorées façon iOS,
 * trois étapes, confiance, installation, appel final, pied compact. Chaque bloc apparaît en
 * douceur au défilement.
 * Sur ordinateur, le même univers en deux colonnes et en grilles larges.
 */
import './accueil.css'

import { MagnifyingGlass } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Logo } from '@/composants/Logo'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

import { Apparition } from './Apparition'
import { useCibles } from './cibles'
import { Heros, ID_ACTIONS } from './Heros'
import { SectionInstaller } from './Installer'
import { PiedDePage } from './PiedDePage'
import { CarteRecherche } from './Recherche'
import { AppelFinal, ID_APPEL_FINAL, SectionConfiance, SectionEtapes, SectionServices } from './Sections'
import { SectionVilles } from './Villes'

export function PageAccueil() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-background text-foreground">
      <EnTete />
      <main className="pt-2 pb-12 sm:pt-4 sm:pb-16">
        <Heros />
        <CarteRecherche />
        <div className="mt-10 space-y-11 sm:mt-14 sm:space-y-16">
          <Apparition>
            <SectionVilles />
          </Apparition>
          <Apparition>
            <SectionServices />
          </Apparition>
          <Apparition>
            <SectionEtapes />
          </Apparition>
          <Apparition>
            <SectionConfiance />
          </Apparition>
          <Apparition>
            <SectionInstaller />
          </Apparition>
          <Apparition>
            <AppelFinal />
          </Apparition>
        </div>
      </main>
      <PiedDePage />
      <BarreAction />
    </div>
  )
}

function EnTete() {
  const { espace, services } = useCibles()
  return (
    <header className="pt-sur sticky top-0 z-40 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link to="/" aria-label="BARA’CHAP, accueil" className="min-w-0 shrink">
          <Logo />
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {espace ? (
            <Link {...espace} className={variantesBouton({ variante: 'sombre', taille: 'petite' })}>
              Mon espace
            </Link>
          ) : (
            <>
              <Link
                {...services}
                className={cn(variantesBouton({ variante: 'discret', taille: 'petite' }), 'hidden lg:inline-flex')}
              >
                Proposer mes services
              </Link>
              <Link
                to="/connexion"
                className={cn(variantesBouton({ variante: 'contour', taille: 'petite' }), 'h-10 px-4 text-[14px]')}
              >
                Se connecter
              </Link>
              <Link
                to="/inscription"
                className={cn(
                  variantesBouton({ variante: 'sombre', taille: 'petite' }),
                  'hidden h-10 px-4 text-[14px] sm:inline-flex',
                )}
              >
                Créer un compte
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

/** Au téléphone, une fois les boutons du héros passés, l'action principale reste à portée de pouce. */
function BarreAction() {
  const { besoin } = useCibles()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const heros = document.getElementById(ID_ACTIONS)
    const appel = document.getElementById(ID_APPEL_FINAL)
    if (!heros || !appel) return
    // Visible entre les boutons du héros et l'appel final, qui portent déjà l'action.
    let herosPasse = false
    let appelAtteint = false
    const observateur = new IntersectionObserver((entrees) => {
      for (const entree of entrees) {
        if (entree.target === heros) herosPasse = !entree.isIntersecting && entree.boundingClientRect.top < 0
        else appelAtteint = entree.isIntersecting || entree.boundingClientRect.top < 0
      }
      setVisible(herosPasse && !appelAtteint)
    })
    observateur.observe(heros)
    observateur.observe(appel)
    return () => observateur.disconnect()
  }, [])

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+0.85rem)] transition-all duration-300 lg:hidden',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0',
      )}
      inert={!visible}
    >
      <Link
        {...besoin}
        className={cn(
          variantesBouton({ taille: 'grande' }),
          'accueil-bouton-marque mx-auto flex w-full max-w-md shadow-flottant',
        )}
      >
        <MagnifyingGlass weight="bold" className="size-5" aria-hidden />
        Trouver un pro
      </Link>
    </div>
  )
}
