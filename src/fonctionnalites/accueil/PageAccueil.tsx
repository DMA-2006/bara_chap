/**
 * Page d'accueil publique. Une seule colonne sur téléphone, des grilles sur ordinateur :
 * en-tête, bandeau principal, métiers, offres, étapes, garanties, zones, appel final, pied de page.
 */
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import { ArrowRight, Building2, Check, MapPin, Wrench } from 'lucide-react'
import type { ReactNode } from 'react'

import { type Metier, METIERS } from '@/api/demandes'
import { espaceDuRole, requeteMoi } from '@/api/moi'
import { ICONES_METIERS } from '@/composants/icones-metiers'
import { Logo, LogoComplet } from '@/composants/Logo'
import { jetonCourant } from '@/lib/session'
import { cn } from '@/lib/utils'
import { COMMUNES } from '@/lib/validation'

import { DESCRIPTIONS_METIERS, ETAPES, GARANTIES } from './contenu'

// Calculée au chargement : l'année ne change pas pendant une visite.
const ANNEE = new Date().getFullYear()

const bouton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
const boutonPrincipal = cn(bouton, 'bg-primary text-primary-foreground hover:bg-primary/90')

/** Où mènent les boutons : l'espace du visiteur s'il est connecté, sinon l'inscription. */
function useCibles() {
  const connecte = jetonCourant() !== null
  const { data: moi } = useQuery({ ...requeteMoi, enabled: connecte })
  const role = connecte ? moi?.utilisateur.role : undefined
  const espace: LinkProps | undefined = role ? { to: espaceDuRole(role) } : undefined
  // Un client connecté arrive directement sur le formulaire, métier déjà choisi.
  const demande = (categorie?: Metier): LinkProps =>
    role === 'client'
      ? { to: '/client/demandes/nouvelle', search: categorie ? { categorie } : {} }
      : (espace ?? { to: '/inscription' })
  return { espace, demande }
}

export function PageAccueil() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <EnTete />
      <main>
        <Bandeau />
        <Metiers />
        <Offres />
        <Etapes />
        <Garanties />
        <Zones />
        <AppelFinal />
      </main>
      <PiedDePage />
    </div>
  )
}

function Section({ id, titre, intro, children }: { id?: string; titre: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id && `${id}-titre`} className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mb-8 max-w-2xl space-y-2 sm:mb-10">
          <h2 id={id && `${id}-titre`} className="text-2xl font-bold tracking-tight sm:text-3xl">
            {titre}
          </h2>
          {intro && <p className="text-muted-foreground sm:text-lg">{intro}</p>}
        </div>
        {children}
      </div>
    </section>
  )
}

function EnTete() {
  const { espace } = useCibles()
  const lien = 'text-sm font-medium text-muted-foreground transition-colors hover:text-foreground'
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link to="/" aria-label="BARA’CHAP, accueil" className="min-w-0">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="ml-auto hidden items-center gap-6 md:flex">
          <a href="#metiers" className={lien}>
            Nos métiers
          </a>
          <a href="#etapes" className={lien}>
            Comment ça marche
          </a>
          <Link to="/inscription" search={{ profil: 'reparateur' }} className={lien}>
            Devenir réparateur
          </Link>
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          {espace ? (
            <Link {...espace} className={cn(boutonPrincipal, 'h-10')}>
              Mon espace
            </Link>
          ) : (
            <>
              <Link to="/connexion" className={cn(bouton, 'h-10 px-4 hover:bg-muted')}>
                Se connecter
              </Link>
              <Link to="/inscription" className={cn(boutonPrincipal, 'hidden h-10 sm:inline-flex')}>
                Créer un compte
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function Bandeau() {
  const { espace, demande } = useCibles()
  return (
    <section className="px-3 pt-3 sm:px-5 sm:pt-6">
      <div className="mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-[2rem] bg-primary px-6 py-12 text-primary-foreground sm:px-12 sm:py-16 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-7">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm">
            <MapPin className="size-4" aria-hidden /> Grand Abidjan · 13 communes
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            Une panne dans vos locaux&nbsp;? On s’en occupe.
          </h1>
          <p className="max-w-xl text-lg text-primary-foreground/85">
            Plomberie, électricité, climatisation : BARA’CHAP trouve le bon réparateur, vous annonce le prix avant les
            travaux et suit l’intervention jusqu’au bout.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link {...demande()} className={cn(bouton, 'h-12 bg-white px-6 text-primary hover:bg-white/90')}>
              Signaler une panne <ArrowRight className="size-4" aria-hidden />
            </Link>
            {!espace && (
              <Link to="/connexion" className={cn(bouton, 'h-12 border border-white/40 px-6 hover:bg-white/10')}>
                J’ai déjà un compte
              </Link>
            )}
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-primary-foreground/85">
            {['Prix ferme avant travaux', 'Réparateurs vérifiés', 'Garantie 30 jours'].map((point) => (
              <li key={point} className="flex items-center gap-1.5">
                <Check className="size-4" aria-hidden /> {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden justify-center lg:flex">
          <div className="rounded-[2rem] bg-creme p-8 shadow-xl shadow-black/10">
            <LogoComplet className="h-80 w-auto" />
          </div>
        </div>
      </div>
    </section>
  )
}

function Metiers() {
  const { demande } = useCibles()
  return (
    <Section id="metiers" titre="Nos métiers" intro="Trois métiers, des réparateurs spécialisés pour chacun.">
      <ul className="grid gap-4 md:grid-cols-3">
        {ICONES_METIERS.map(({ metier, icone: Icone, couleur }) => (
          <li key={metier}>
            <Link
              {...demande(metier)}
              className="group flex h-full flex-col gap-4 rounded-3xl border bg-card p-6 transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-muted">
                <Icone className={cn('size-6', couleur)} aria-hidden />
              </span>
              <span className="space-y-1.5">
                <span className="block text-lg font-semibold">{METIERS[metier]}</span>
                <span className="block text-muted-foreground">{DESCRIPTIONS_METIERS[metier].texte}</span>
              </span>
              <span className="text-sm text-muted-foreground">{DESCRIPTIONS_METIERS[metier].exemples}</span>
              <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Demander une intervention
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Offres() {
  const { espace } = useCibles()
  return (
    <section className="px-5">
      <div className="mx-auto grid max-w-6xl gap-4 md:grid-cols-2">
        <CarteOffre
          sombre
          icone={<Building2 className="size-5" aria-hidden />}
          etiquette="Entreprises"
          titre="Un seul interlocuteur pour tous vos locaux"
          texte="Restaurants, boutiques, bureaux : signalez une panne en deux minutes et suivez tout depuis votre espace."
          lien={espace ? { ...espace } : { to: '/inscription' }}
          action={espace ? 'Ouvrir mon espace' : 'Créer un compte entreprise'}
        />
        <CarteOffre
          icone={<Wrench className="size-5" aria-hidden />}
          etiquette="Réparateurs"
          titre="Des chantiers près de chez vous"
          texte="Plombier, électricien, frigoriste ? Rejoignez le réseau : nous vous proposons des chantiers et vous payons par Mobile Money."
          lien={{ to: '/inscription', search: { profil: 'reparateur' } }}
          action="Devenir réparateur"
        />
      </div>
    </section>
  )
}

function CarteOffre({
  sombre = false,
  icone,
  etiquette,
  titre,
  texte,
  lien,
  action,
}: {
  sombre?: boolean
  icone: ReactNode
  etiquette: string
  titre: string
  texte: string
  lien: LinkProps
  action: string
}) {
  return (
    <article
      className={cn(
        'flex flex-col gap-5 rounded-[2rem] p-8 sm:p-10',
        sombre ? 'bg-neutral-900 text-white' : 'bg-creme text-foreground',
      )}
    >
      <p
        className={cn(
          'inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-sm font-medium',
          sombre ? 'bg-white/10' : 'bg-primary/10 text-primary',
        )}
      >
        {icone} {etiquette}
      </p>
      <h2 className="text-2xl font-bold tracking-tight">{titre}</h2>
      <p className={sombre ? 'text-white/75' : 'text-muted-foreground'}>{texte}</p>
      <Link
        {...lien}
        className={cn(
          bouton,
          'mt-auto w-fit',
          sombre
            ? 'bg-white text-neutral-900 hover:bg-white/90'
            : 'bg-primary text-primary-foreground hover:bg-primary/90',
        )}
      >
        {action} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </article>
  )
}

function Etapes() {
  return (
    <Section id="etapes" titre="Comment ça marche" intro="De la panne à la facture, quatre étapes, sans surprise.">
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ETAPES.map(({ titre, texte, icone: Icone }, i) => (
          <li key={titre} className="space-y-4 rounded-3xl border bg-card p-6">
            <div className="flex items-center justify-between">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Icone className="size-5" aria-hidden />
              </span>
              <span className="text-3xl font-extrabold text-muted-foreground/30" aria-hidden>
                0{i + 1}
              </span>
            </div>
            <h3 className="font-semibold">{titre}</h3>
            <p className="text-sm text-muted-foreground">{texte}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Garanties() {
  return (
    <section className="bg-creme py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="mb-10 max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
          Pourquoi les entreprises nous font confiance
        </h2>
        <ul className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {GARANTIES.map(({ icone: Icone, titre, texte }) => (
            <li key={titre} className="space-y-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-background text-primary shadow-sm">
                <Icone className="size-5" aria-hidden />
              </span>
              <h3 className="font-semibold">{titre}</h3>
              <p className="text-sm text-muted-foreground">{texte}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Zones() {
  return (
    <Section id="zones" titre="Où intervenons-nous ?" intro="Dans les 13 communes du Grand Abidjan.">
      <ul className="flex flex-wrap gap-2">
        {Object.values(COMMUNES).map((commune) => (
          <li key={commune} className="flex items-center gap-1.5 rounded-full border bg-card px-4 py-2 text-sm">
            <MapPin className="size-3.5 text-primary" aria-hidden /> {commune}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function AppelFinal() {
  const { espace, demande } = useCibles()
  return (
    <section className="px-5 pb-14 sm:pb-20">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 rounded-[2rem] bg-primary px-8 py-10 text-primary-foreground sm:flex-row sm:items-center sm:justify-between sm:px-12">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Une panne en ce moment&nbsp;?</h2>
          <p className="text-primary-foreground/85">Décrivez-la maintenant, nous revenons vers vous avec un prix.</p>
        </div>
        <Link {...demande()} className={cn(bouton, 'h-12 shrink-0 bg-white px-6 text-primary hover:bg-white/90')}>
          {espace ? 'Signaler une panne' : 'Créer mon compte'} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  )
}

function PiedDePage() {
  const { espace } = useCibles()
  const lien = 'text-sm text-muted-foreground transition-colors hover:text-foreground'
  return (
    <footer className="border-t bg-background">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4 lg:col-span-2">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">
            Réparations et petits travaux pour les entreprises du Grand Abidjan, par des réparateurs vérifiés.
          </p>
        </div>
        <nav aria-label="Métiers" className="space-y-3">
          <h2 className="text-sm font-semibold">Métiers</h2>
          <ul className="space-y-2">
            {Object.values(METIERS).map((metier) => (
              <li key={metier}>
                <a href="#metiers" className={lien}>
                  {metier}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Compte" className="space-y-3">
          <h2 className="text-sm font-semibold">Compte</h2>
          <ul className="space-y-2">
            {espace ? (
              <li>
                <Link {...espace} className={lien}>
                  Mon espace
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <Link to="/connexion" className={lien}>
                    Se connecter
                  </Link>
                </li>
                <li>
                  <Link to="/inscription" className={lien}>
                    Créer un compte
                  </Link>
                </li>
              </>
            )}
            <li>
              <Link to="/inscription" search={{ profil: 'reparateur' }} className={lien}>
                Devenir réparateur
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-5 py-5 text-sm text-muted-foreground">
          © {ANNEE} BARA’CHAP · Abidjan, Côte d’Ivoire
        </p>
      </div>
    </footer>
  )
}
