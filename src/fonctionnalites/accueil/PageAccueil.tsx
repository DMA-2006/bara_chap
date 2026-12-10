/**
 * Page d'accueil publique, pensée d'abord pour le téléphone : un en-tête aux couleurs de
 * BARA'CHAP (zone desservie, barre « quelle panne ? », métiers), des bannières qui défilent,
 * les étapes en cartes, puis une barre de navigation en bas d'écran avec le bouton principal.
 * Sur ordinateur, les mêmes blocs s'étalent en grilles et la barre du bas disparaît.
 */
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  Camera,
  ChevronRight,
  ClipboardCheck,
  FileText,
  House,
  ListChecks,
  MapPin,
  Search,
  ShieldCheck,
  UserRound,
  Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { type Metier, METIERS } from '@/api/demandes'
import { espaceDuRole, requeteMoi } from '@/api/moi'
import { ICONES_METIERS } from '@/composants/icones-metiers'
import { Logo, LogoComplet } from '@/composants/Logo'
import { jetonCourant } from '@/lib/session'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

// Calculée au chargement : l'année ne change pas pendant une visite.
const ANNEE = new Date().getFullYear()

const ETAPES: readonly { titre: string; texte: string; icone: LucideIcon; fond: string; repere: string }[] = [
  {
    titre: 'Décrivez la panne',
    texte: 'Quelques photos ou une note vocale suffisent, depuis votre téléphone.',
    icone: Camera,
    fond: 'bg-sky-100 text-sky-700',
    repere: 'Photos, vocal',
  },
  {
    titre: 'Recevez un devis',
    texte: 'BARA’CHAP consulte ses réparateurs et vous envoie un prix ferme.',
    icone: FileText,
    fond: 'bg-amber-100 text-amber-700',
    repere: 'Prix ferme',
  },
  {
    titre: 'Un réparateur intervient',
    texte: 'Après votre accord et l’acompte, un réparateur vérifié vient sur place.',
    icone: Wrench,
    fond: 'bg-orange-100 text-orange-700',
    repere: 'Vérifié',
  },
  {
    titre: 'Validez le travail',
    texte: 'Photos avant et après à l’appui. Vous validez, puis vous recevez la facture.',
    icone: ClipboardCheck,
    fond: 'bg-emerald-100 text-emerald-700',
    repere: 'Garanti 30 j',
  },
]

const GARANTIES: readonly { icone: LucideIcon; titre: string; texte: string }[] = [
  {
    icone: ShieldCheck,
    titre: 'Réparateurs vérifiés',
    texte: 'Identité contrôlée, références appelées, contrat signé.',
  },
  { icone: FileText, titre: 'Prix annoncé à l’avance', texte: 'Le devis est fixé avant le début des travaux.' },
  { icone: Camera, titre: 'Preuves en photos', texte: 'Le réparateur photographie le travail avant et après.' },
  { icone: ClipboardCheck, titre: 'Garantie 30 jours', texte: 'Une panne qui revient ? Le réparateur repasse.' },
]

/** Où mènent les boutons selon le visiteur : son espace s'il est connecté, sinon la connexion. */
function useCibles() {
  const connecte = jetonCourant() !== null
  const { data: moi } = useQuery({ ...requeteMoi, enabled: connecte })
  const role = connecte ? moi?.utilisateur.role : undefined
  const compte: LinkProps = role ? { to: espaceDuRole(role) } : { to: '/connexion' }
  // Un client connecté arrive directement sur le formulaire, métier déjà choisi.
  const demande = (categorie?: Metier): LinkProps =>
    role === 'client'
      ? { to: '/client/demandes/nouvelle', search: categorie ? { categorie } : {} }
      : role
        ? { to: espaceDuRole(role) }
        : { to: '/connexion' }
  return { compte, demande, connecte: Boolean(role) }
}

function Titre({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="scroll-mt-6 text-lg font-semibold sm:text-xl">
      {children}
    </h2>
  )
}

/** La barre du haut : logo, liens, compte. Plate, sur le fond crème. */
function BarreDuHaut() {
  const { compte, connecte } = useCibles()
  return (
    <header className="sticky top-0 z-40 border-b bg-creme/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5">
        <Link to="/" aria-label="BARA’CHAP, accueil">
          <Logo />
        </Link>
        <nav className="ml-auto hidden items-center gap-6 text-sm font-medium md:flex">
          <a href="#comment-ca-marche" className="text-muted-foreground hover:text-foreground">
            Comment ça marche
          </a>
          <Link
            to="/connexion"
            search={{ profil: 'reparateur' }}
            className="text-muted-foreground hover:text-foreground"
          >
            Devenir réparateur
          </Link>
        </nav>
        <Link
          {...compte}
          className="ml-auto inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 md:ml-0"
        >
          {connecte ? 'Mon espace' : 'Se connecter'}
        </Link>
      </div>
    </header>
  )
}

/** L'accroche, dans une carte rouge qui reste dans les marges de la page. */
function Accroche() {
  const { demande } = useCibles()
  return (
    <section className="overflow-hidden rounded-3xl bg-primary text-primary-foreground">
      <div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:items-center">
        <div className="min-w-0 space-y-5">
          <a href="#zones" className="inline-flex items-center gap-1.5 text-sm opacity-90 hover:opacity-100">
            <MapPin className="size-4" aria-hidden />
            Grand Abidjan · {Object.keys(COMMUNES).length} communes
            <ChevronRight className="size-4" aria-hidden />
          </a>
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            Une panne dans vos locaux&nbsp;? On s’en occupe.
          </h1>
          <p className="max-w-xl text-base opacity-90 sm:text-lg">
            Plomberie, électricité, climatisation : BARA’CHAP trouve le bon réparateur, vous annonce le prix et suit
            l’intervention jusqu’au bout.
          </p>
          <Link
            {...demande()}
            aria-label="Décrire une panne"
            className="flex h-12 max-w-xl items-center gap-3 rounded-full bg-background pl-4 pr-1.5 text-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
          >
            <Search className="size-5 text-muted-foreground" aria-hidden />
            <span className="flex-1 truncate text-sm text-muted-foreground">
              Quelle panne&nbsp;? Fuite, clim, coupure de courant…
            </span>
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Camera className="size-4" aria-hidden />
            </span>
          </Link>
        </div>
        <div className="hidden justify-center md:flex">
          <div className="flex aspect-square w-full max-w-xs items-center justify-center rounded-3xl bg-creme p-6 shadow-sm">
            <LogoComplet className="size-full" />
          </div>
        </div>
      </div>
    </section>
  )
}

/** Les métiers, en pastilles : un toucher ouvre la demande, métier déjà choisi. */
function Metiers() {
  const { demande, compte } = useCibles()
  const pastille =
    'flex size-16 items-center justify-center rounded-full bg-background shadow-sm ring-1 ring-black/5 transition group-hover:ring-primary/40'
  return (
    <section aria-labelledby="titre-metiers" className="space-y-4">
      <Titre id="titre-metiers">Que faut-il réparer&nbsp;?</Titre>
      <ul className="grid grid-cols-4 gap-2 sm:flex sm:gap-8">
        {ICONES_METIERS.map(({ metier, icone: Icone, couleur }) => (
          <li key={metier}>
            <Link {...demande(metier)} className="group flex flex-col items-center gap-2 text-center">
              <span className={pastille}>
                <Icone className={cn('size-7', couleur)} aria-hidden />
              </span>
              <span className="text-xs font-medium sm:text-sm">{METIERS[metier]}</span>
            </Link>
          </li>
        ))}
        <li>
          <Link {...compte} className="group flex flex-col items-center gap-2 text-center">
            <span className={pastille}>
              <ListChecks className="size-7 text-primary" aria-hidden />
            </span>
            <span className="text-xs font-medium sm:text-sm">Mes demandes</span>
          </Link>
        </li>
      </ul>
    </section>
  )
}

/** Trois raisons d'agir, en cartes pleines : empilées sur téléphone, côte à côte ensuite. */
function Bannieres() {
  const { demande } = useCibles()
  const classesBouton =
    'mt-auto inline-flex h-10 w-fit items-center rounded-full bg-background px-5 text-sm font-semibold text-foreground hover:bg-background/90'
  const classesCarte = 'flex min-h-44 flex-col gap-2 rounded-3xl p-6 text-white'
  return (
    <section aria-labelledby="titre-offre" className="space-y-4">
      <Titre id="titre-offre">BARA’CHAP pour votre entreprise</Titre>
      <ul className="grid gap-4 lg:grid-cols-3">
        <li className={cn(classesCarte, 'bg-[#8f1214]')}>
          <h3 className="text-xl font-bold">Une panne&nbsp;? Un prix ferme.</h3>
          <p className="text-sm opacity-90">
            Décrivez-la en photos, BARA’CHAP vous envoie un devis avant tout travail.
          </p>
          <Link {...demande()} className={classesBouton}>
            Signaler une panne
          </Link>
        </li>
        <li className={cn(classesCarte, 'bg-emerald-800')}>
          <h3 className="text-xl font-bold">Garantie 30 jours</h3>
          <p className="text-sm opacity-90">
            La panne revient après les travaux&nbsp;? Le réparateur repasse, sans nouveau devis.
          </p>
          <a href="#comment-ca-marche" className={classesBouton}>
            Comment ça marche
          </a>
        </li>
        <li className={cn(classesCarte, 'bg-stone-800')}>
          <h3 className="text-xl font-bold">Vous êtes réparateur&nbsp;?</h3>
          <p className="text-sm opacity-90">Rejoignez le réseau et recevez des missions près de chez vous.</p>
          <Link to="/connexion" search={{ profil: 'reparateur' }} className={classesBouton}>
            Rejoindre le réseau
          </Link>
        </li>
      </ul>
    </section>
  )
}

/** Les étapes, en cartes : deux colonnes sur téléphone, quatre sur ordinateur. */
function Etapes() {
  return (
    <section aria-labelledby="comment-ca-marche" className="space-y-4">
      <Titre id="comment-ca-marche">Comment ça marche</Titre>
      <ol className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {ETAPES.map(({ titre, texte, icone: Icone, fond }, rang) => (
          <li key={titre} className="overflow-hidden rounded-3xl border bg-background">
            <div className={cn('flex aspect-[5/3] items-center justify-center', fond)}>
              <Icone className="size-10 sm:size-12" aria-hidden />
            </div>
            <div className="space-y-1 p-4">
              <p className="text-xs font-semibold text-primary">Étape {rang + 1}</p>
              <h3 className="font-semibold leading-snug">{titre}</h3>
              <p className="text-sm text-muted-foreground">{texte}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Garanties() {
  return (
    <section aria-labelledby="titre-garanties" className="space-y-4">
      <Titre id="titre-garanties">Pourquoi BARA'CHAP</Titre>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {GARANTIES.map(({ icone: Icone, titre, texte }) => (
          <li key={titre} className="flex gap-3 rounded-3xl border bg-background p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Icone className="size-5 text-primary" aria-hidden />
            </span>
            <div>
              <h3 className="font-medium">{titre}</h3>
              <p className="text-sm text-muted-foreground">{texte}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Zones() {
  return (
    <section aria-labelledby="zones" className="space-y-4">
      <Titre id="zones">Où nous intervenons</Titre>
      <ul className="flex flex-wrap gap-2">
        {Object.values(COMMUNES).map((commune) => (
          <li key={commune} className="rounded-full border bg-background px-3 py-1.5 text-sm">
            {commune}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Sur téléphone : la barre du bas, avec le bouton principal au centre. */
function BarreDuBas() {
  const { compte, demande, connecte } = useCibles()
  const classesOnglet = 'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground'
  return (
    <nav
      aria-label="Navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center px-2">
        <a href="#haut" className={cn(classesOnglet, 'font-medium text-primary')} aria-current="page">
          <House className="size-5" aria-hidden />
          Accueil
        </a>
        <a href="#comment-ca-marche" className={classesOnglet}>
          <ListChecks className="size-5" aria-hidden />
          Étapes
        </a>
        <div className="flex flex-1 justify-center py-1.5">
          <Link
            {...demande()}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <Wrench className="size-4" aria-hidden />
            Panne
          </Link>
        </div>
        <Link to="/connexion" search={{ profil: 'reparateur' }} className={classesOnglet}>
          <Wrench className="size-5" aria-hidden />
          Réparateurs
        </Link>
        <Link {...compte} className={classesOnglet}>
          <UserRound className="size-5" aria-hidden />
          {connecte ? 'Mon espace' : 'Compte'}
        </Link>
      </div>
    </nav>
  )
}

export function PageAccueil() {
  return (
    <div id="haut" className="min-h-dvh bg-creme pb-24 md:pb-0">
      <BarreDuHaut />
      <main className="mx-auto max-w-6xl space-y-10 px-4 py-6 md:space-y-14 md:py-10">
        <Accroche />
        <Metiers />
        <Bannieres />
        <Etapes />
        <Garanties />
        <Zones />
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 text-sm text-muted-foreground">
        © {ANNEE} BARA'CHAP · Abidjan, Côte d'Ivoire
      </footer>
      <BarreDuBas />
    </div>
  )
}
