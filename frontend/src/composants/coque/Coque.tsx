/**
 * Le cadre des espaces connectés, façon app native (direction v5) :
 * - au téléphone, une barre du haut légère (logo, bascule de mode si le compte en a deux,
 *   bouton « Aide », avatar → compte) et une barre d'onglets iOS ancrée en bas : icône + libellé
 *   toujours visibles, onglet actif en rouge (icône pleine), action n°1 du mode en gros bouton
 *   rond `bg-marque` au centre ;
 * - sur ordinateur, une barre latérale façon iPadOS (tuiles d'icône colorées, rubriques,
 *   élément actif en carte blanche) et un contenu large pour les grilles.
 *
 * Elle porte aussi le guidage (src/fonctionnalites/guidage) : l'écran de bienvenue au premier
 * lancement de chaque mode (client, prestataire), l'astuce du bouton central et la feuille
 * « Aide », ouverte depuis la barre du haut ou la barre latérale.
 */
import { Question, SignOut } from '@phosphor-icons/react'
import { Link, useLocation } from '@tanstack/react-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { useImageProtegee } from '@/api/images'
import type { MonCompte } from '@/api/types'
import { Avatar } from '@/composants/Avatar'
import { Logo, MarqueLogo } from '@/composants/Logo'
import { TuileIcone } from '@/composants/TuileIcone'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { Astuce } from '@/fonctionnalites/guidage/Astuce'
import { Bienvenue } from '@/fonctionnalites/guidage/Bienvenue'
import { FeuilleAide } from '@/fonctionnalites/guidage/FeuilleAide'
import { dejaVu, marquerVu, sujetBienvenue } from '@/fonctionnalites/guidage/memoire'
import { useQuitter } from '@/lib/quitter'
import { espaceDuCompte } from '@/lib/roles'
import { cn } from '@/lib/utils'

import { BasculeMode } from './BasculeMode'
import {
  ACCUEIL_DU_MODE,
  capacitesDuCompte,
  LIBELLES_GROUPES,
  libelleDuCompte,
  type Mode,
  modeDuChemin,
  modesDuCompte,
  type Onglet,
  ongletsDuRole,
  ongletsParGroupe,
} from './navigation'

/** Les astuces du bouton central, par mode. */
const ASTUCES: Readonly<Partial<Record<Mode, { id: string; texte: string }>>> = {
  client: { id: 'client-exposer', texte: 'Touchez ici pour demander un pro.' },
  prestataire: { id: 'prestataire-opportunites', texte: 'Les demandes près de chez vous sont ici.' },
}

export function Coque({ moi, children }: { moi: MonCompte; children: ReactNode }) {
  const chemin = useLocation({ select: (l) => l.pathname })
  const { id, role, nom } = moi.utilisateur
  const modes = modesDuCompte(role, capacitesDuCompte(moi))
  const mode = modeDuChemin(chemin, modes)
  const onglets = ongletsDuRole(role, mode)
  const large = role === 'operateur' || role === 'admin'
  const photo = useImageProtegee(moi.photo_url)
  const accueil = modes.length > 0 ? ACCUEIL_DU_MODE[mode] : espaceDuCompte(moi)

  const guide = mode === 'equipe' ? null : mode
  const [bienvenueVue, setBienvenueVue] = useState<Readonly<Record<string, boolean>>>({})
  const sujet = guide ? sujetBienvenue(id, guide) : null
  const bienvenue = sujet !== null && !(bienvenueVue[sujet] ?? dejaVu(sujet))
  const [aide, setAide] = useState(false)
  const contenu = useEntreePage(chemin)
  // La feuille d'aide se ferme quand on change d'écran (lien suivi depuis la feuille).
  const [cheminAide, setCheminAide] = useState(chemin)
  if (cheminAide !== chemin) {
    setCheminAide(chemin)
    if (aide) setAide(false)
  }

  function finirBienvenue() {
    if (!sujet) return
    marquerVu(sujet)
    setBienvenueVue((vues) => ({ ...vues, [sujet]: true }))
  }

  function revoirBienvenue() {
    if (!sujet) return
    setAide(false)
    setBienvenueVue((vues) => ({ ...vues, [sujet]: false }))
  }

  return (
    <div className="min-h-dvh">
      <BarreLaterale
        onglets={onglets}
        chemin={chemin}
        moi={moi}
        modes={modes}
        mode={mode}
        photo={photo}
        accueil={accueil}
        surAide={() => setAide(true)}
      />
      <header
        className="pt-sur sticky top-0 z-40 border-b border-border/50 bg-background/80 backdrop-blur-xl lg:hidden"
        style={{ viewTransitionName: 'en-tete-coque' }}
      >
        <div className="flex h-14 items-center gap-1.5 px-3">
          <Link
            to={accueil}
            aria-label="Accueil de mon espace"
            className="flex min-w-0 items-center gap-2 rounded-full pl-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {modes.length > 1 ? (
              <MarqueLogo className="size-9" />
            ) : (
              <Logo className="[&_img:first-child]:size-9 [&_img:last-child]:h-7" />
            )}
          </Link>
          <BasculeMode modes={modes} actuel={mode} compacte className="ml-auto" />
          <button
            type="button"
            onClick={() => setAide(true)}
            aria-label="Aide"
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              modes.length < 2 && 'ml-auto',
            )}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-card shadow-carte">
              <Question className="size-5 text-primary" weight="bold" aria-hidden />
            </span>
          </button>
          <Link
            to="/compte"
            aria-label="Mon compte"
            className="-ml-1 flex size-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Avatar nom={nom} photo={photo} className="size-9 shadow-carte" />
          </Link>
        </div>
      </header>
      <main className="pb-[calc(env(safe-area-inset-bottom)+7rem)] lg:pb-16 lg:pl-72">
        <div
          ref={contenu}
          className={cn(
            'mx-auto animate-apparition px-4 pt-5 sm:px-6 lg:px-10 lg:pt-10',
            large ? 'max-w-7xl' : 'max-w-6xl',
          )}
        >
          {children}
        </div>
      </main>
      <BarreOnglets onglets={onglets} chemin={chemin} astuce={ASTUCES[mode]} astuceActive={!bienvenue} />
      <FeuilleAide
        ouverte={aide}
        surFermeture={() => setAide(false)}
        mode={mode}
        {...(guide && { surRevoir: revoirBienvenue })}
      />
      {bienvenue && guide && <Bienvenue mode={guide} prenom={nom.split(/\s+/)[0]} surFin={finirBienvenue} />}
    </div>
  )
}

/**
 * L'entrée d'un nouvel écran quand le navigateur n'a pas l'API View Transitions (le routeur
 * l'utilise sinon, voir main.tsx et index.css) : le contenu arrive en fondu en montant de 8 px,
 * comme avec l'API. Transform et opacité seulement ; rien si les mouvements sont réduits.
 */
function useEntreePage(chemin: string) {
  const ref = useRef<HTMLDivElement>(null)
  const precedent = useRef(chemin)
  useEffect(() => {
    if (precedent.current === chemin) return
    precedent.current = chemin
    const el = ref.current
    if (!el || typeof el.animate !== 'function' || 'startViewTransition' in document) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    el.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
  }, [chemin])
  return ref
}

/**
 * Au téléphone : la barre d'onglets iOS, ancrée en bas (fond translucide flouté, filet fin).
 * Icône + libellé toujours visibles ; l'onglet actif est rouge, icône pleine. L'action n°1 du
 * mode est un rond en dégradé qui dépasse de la barre.
 */
function BarreOnglets({
  onglets,
  chemin,
  astuce,
  astuceActive,
}: {
  onglets: Onglet[]
  chemin: string
  astuce: { id: string; texte: string } | undefined
  astuceActive: boolean
}) {
  return (
    <nav
      aria-label="Navigation principale"
      className="pb-sur fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-card/85 backdrop-blur-xl lg:hidden"
      style={{ viewTransitionName: 'barre-onglets' }}
    >
      <ul className="mx-auto flex h-[62px] max-w-lg items-stretch px-1">
        {onglets
          .filter((onglet) => !onglet.lateral)
          .map((onglet) => {
            const actif = onglet.actif(chemin)
            const Icone = onglet.icone
            if (onglet.principal) {
              const lien = (
                <Link
                  to={onglet.to}
                  aria-label={onglet.libelle}
                  aria-current={actif ? 'page' : undefined}
                  className="group -mt-6 flex min-w-0 flex-col items-center gap-0.5 rounded-2xl focus-visible:outline-none"
                >
                  <span className="flex size-[58px] items-center justify-center rounded-full bg-marque text-white shadow-rouge ring-4 ring-background transition-transform duration-150 group-active:scale-[0.92] group-active:duration-75 group-focus-visible:ring-ring">
                    <Icone className="size-7" weight="bold" aria-hidden />
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'max-w-full truncate text-[10.5px] font-semibold',
                      actif ? 'text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {onglet.libelle}
                  </span>
                </Link>
              )
              return (
                <li key={onglet.to} className="flex flex-1 justify-center">
                  {astuce ? (
                    <Astuce id={astuce.id} texte={astuce.texte} actif={astuceActive} className="self-start">
                      {lien}
                    </Astuce>
                  ) : (
                    lien
                  )}
                </li>
              )
            }
            return (
              <li key={onglet.to} className="flex min-w-0 flex-1">
                <Link
                  to={onglet.to}
                  aria-label={onglet.libelle}
                  aria-current={actif ? 'page' : undefined}
                  className={cn(
                    'group flex w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                    actif ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icone
                    className={cn(
                      'size-[26px] transition-transform duration-150 group-active:scale-[0.86] group-active:duration-75',
                      actif && 'animate-rebond',
                    )}
                    weight={actif ? 'fill' : 'regular'}
                    aria-hidden
                  />
                  <span className="max-w-full truncate px-0.5 text-[10.5px] font-semibold">{onglet.libelle}</span>
                </Link>
              </li>
            )
          })}
      </ul>
    </nav>
  )
}

/** Sur ordinateur : la barre latérale façon iPadOS, tuiles d'icône colorées et rubriques. */
function BarreLaterale({
  onglets,
  chemin,
  moi,
  modes,
  mode,
  photo,
  accueil,
  surAide,
}: {
  onglets: Onglet[]
  chemin: string
  moi: MonCompte
  modes: Mode[]
  mode: Mode
  photo: string | null
  accueil: '/client' | '/reparateur' | '/equipe'
  surAide: () => void
}) {
  const quitter = useQuitter()
  const { nom, email } = moi.utilisateur
  const principal = onglets.find((o) => o.principal)
  const ligne =
    'flex h-11 w-full items-center gap-3 rounded-xl px-2 text-[15px] transition-[background-color,box-shadow,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 hidden w-72 flex-col border-r border-border bg-creme px-4 pt-6 pb-4 lg:flex"
      style={{ viewTransitionName: 'barre-laterale' }}
    >
      <Link
        to={accueil}
        aria-label="Accueil de mon espace"
        className="self-start rounded-xl px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Logo className="[&_img:first-child]:size-10 [&_img:last-child]:h-8" />
      </Link>
      <BasculeMode modes={modes} actuel={mode} compacte className="mt-6" />
      {principal && (
        <Link
          to={principal.to}
          aria-current={principal.actif(chemin) ? 'page' : undefined}
          className={cn(variantesBouton({ variante: 'marque' }), 'mt-5 h-12 w-full')}
        >
          <principal.icone className="size-5" weight="bold" aria-hidden />
          {principal.libelleLong ?? principal.libelle}
        </Link>
      )}
      <nav aria-label="Menu" className="-mx-1 mt-6 flex-1 space-y-6 overflow-y-auto px-1">
        {ongletsParGroupe(onglets).map(({ groupe, onglets: liste }) => (
          <div key={groupe}>
            <p className="mb-1.5 px-2 text-[12px] font-semibold tracking-wide text-muted-foreground uppercase">
              {LIBELLES_GROUPES[groupe]}
            </p>
            <ul className="space-y-1">
              {liste.map((onglet) => {
                const actif = onglet.actif(chemin)
                return (
                  <li key={onglet.to}>
                    <Link
                      to={onglet.to}
                      aria-current={actif ? 'page' : undefined}
                      className={cn(
                        ligne,
                        actif
                          ? 'bg-card font-bold text-foreground shadow-carte'
                          : 'font-medium text-foreground/80 hover:bg-white/60 hover:text-foreground',
                      )}
                    >
                      <TuileIcone icone={onglet.icone} teinte={onglet.teinte} taille="xs" />
                      {onglet.libelleLong ?? onglet.libelle}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
      <button
        type="button"
        onClick={surAide}
        className={cn(ligne, 'mt-3 font-medium text-foreground/80 hover:bg-white/60 hover:text-foreground')}
      >
        <TuileIcone icone={Question} teinte="menthe" taille="xs" />
        Aide
      </button>
      <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
        <Link
          to="/compte"
          title={email}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar nom={nom} photo={photo} className="size-9 text-xs" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-bold">{nom}</span>
            <span className="block truncate text-xs text-muted-foreground">{libelleDuCompte(moi)}</span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => void quitter()}
          aria-label="Se déconnecter"
          title="Se déconnecter"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-white/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95"
        >
          <SignOut className="size-[18px]" aria-hidden />
        </button>
      </div>
    </aside>
  )
}
