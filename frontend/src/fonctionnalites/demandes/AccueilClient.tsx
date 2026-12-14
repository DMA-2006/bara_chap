/**
 * Tableau de bord du client, façon app iOS : un grand « Bonjour Awa », le widget héros en
 * dégradé (demandes en cours ou dépenses du mois, avec les 6 derniers mois), quatre tuiles
 * colorées (exposer, pros près de moi, mes demandes, devis à voir), ce qui attend une action,
 * puis l'activité récente. Sur ordinateur : un bento large en deux colonnes.
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import {
  CheckCircle,
  ClipboardText,
  type Icon,
  MapPinArea,
  Plus,
  Receipt,
  Sparkle,
  FileText,
} from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { type ActiviteClient, libelleMois, requeteActivite } from '@/api/activite-client'
import { METIERS, requeteDemandes } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { CarteHero } from '@/composants/CarteHero'
import { GraphiqueBarres } from '@/composants/GraphiqueBarres'
import { ICONES_METIERS } from '@/composants/icones-metiers'
import { fondTeinte, TEINTES, type Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Alerte } from '@/composants/ui/alerte'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { LigneListe, ListeGroupee } from '@/composants/ui/liste-groupee'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { Astuce } from '@/fonctionnalites/guidage/Astuce'
import { dejaVu, sujetBienvenue } from '@/fonctionnalites/guidage/memoire'
import { useMaintenant } from '@/lib/maintenant'
import { cn } from '@/lib/utils'

import { montant } from './activite'
import { DemandeEnAttente, LigneDemande } from './ListeDemandes'
import { useEnvoisDemandes } from './suivi'
import { type ActionClient, ACTIONS_CLIENT, actionsAFaire, compteurs, plusRecentes, prenomDe } from './tableau-de-bord'

const ICONES_ACTIONS: Readonly<Record<ActionClient, { icone: Icon; teinte: Teinte }>> = {
  devis: { icone: Receipt, teinte: 'orange' },
  valider: { icone: CheckCircle, teinte: 'vert' },
  facture: { icone: FileText, teinte: 'indigo' },
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

const dateDuJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Le widget héros : dépenses du mois s'il y en a eu, sinon les demandes en cours. */
function Hero({
  activite,
  enCours,
  chargement,
}: {
  activite: ActiviteClient | null | undefined
  enCours: number | null
  chargement: boolean
}) {
  const series = activite?.series ?? []
  const courant = series.at(-1)
  // Le compte de la liste d'abord : le même que la tuile « Mes demandes ».
  const nombre = enCours ?? activite?.demandes_en_cours ?? null

  if (activite && courant && series.some((m) => m.depenses > 0)) {
    return (
      <CarteHero
        titre="Dépensé ce mois-ci"
        valeur={montant(courant.depenses)}
        sousTitre={`${pluriel(nombre ?? 0, 'demande')} en cours`}
        className="h-full"
      >
        <GraphiqueBarres
          variante="sombre"
          titre="Dépenses des 6 derniers mois, en francs CFA"
          donnees={series.map((m) => ({ libelle: libelleMois(m.mois), valeur: m.depenses }))}
          format={(n) => new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(n)}
          hauteur={80}
        />
      </CarteHero>
    )
  }

  return (
    <CarteHero
      titre="Demandes en cours"
      valeur={
        chargement ? (
          <span
            className="inline-block h-12 w-16 animate-pulse rounded-xl bg-white/20 align-middle"
            aria-label="Chargement…"
          />
        ) : (
          (nombre ?? 0)
        )
      }
      sousTitre={nombre ? 'On s’occupe de tout.' : 'Un besoin ? On trouve le bon pro.'}
      className="h-full"
    >
      {activite && series.some((m) => m.demandes > 0) && (
        <GraphiqueBarres
          variante="sombre"
          titre="Demandes créées ces 6 derniers mois"
          donnees={series.map((m) => ({ libelle: libelleMois(m.mois), valeur: m.demandes }))}
          hauteur={80}
        />
      )}
    </CarteHero>
  )
}

/** Une tuile de raccourci colorée : grosse icône, libellé court, compteur ou pastille. */
function Raccourci({
  libelle,
  icone,
  teinte,
  lien,
  valeur,
  badge,
}: {
  libelle: string
  icone: Icon
  teinte: Teinte
  lien: LinkProps
  valeur?: number | undefined
  badge?: number | undefined
}) {
  return (
    <Link
      {...lien}
      aria-label={badge ? `${libelle} (${badge} nouveau${badge > 1 ? 'x' : ''})` : libelle}
      className={cn(
        'group relative flex min-h-[120px] flex-col justify-between overflow-hidden rounded-2xl bg-card p-4 shadow-carte transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:min-h-[132px]',
      )}
    >
      {/* Un halo de la couleur de la tuile, en haut à droite : coloré sans gêner la lecture. */}
      <span
        aria-hidden
        style={fondTeinte(teinte)}
        className="pointer-events-none absolute -top-10 -right-10 size-28 rounded-full opacity-[0.13] transition-transform duration-300 group-hover:scale-110"
      />
      <span className="flex items-start justify-between gap-2">
        <TuileIcone icone={icone} teinte={teinte} taille="md" />
        {badge ? (
          <span
            aria-hidden
            className="flex h-6 min-w-6 animate-ressort items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-white shadow-rouge"
          >
            {badge}
          </span>
        ) : valeur !== undefined ? (
          <span
            aria-hidden
            className="text-[26px] leading-none font-extrabold tabular-nums"
            style={{ color: TEINTES[teinte].texte }}
          >
            {valeur}
          </span>
        ) : null}
      </span>
      <span className="mt-3 block text-[15px] leading-tight font-bold tracking-tight">{libelle}</span>
    </Link>
  )
}

/**
 * L'astuce du premier passage, sur la tuile « Exposer un besoin ». Sur ordinateur seulement :
 * au téléphone, elle est déjà sur le bouton rond de la barre du bas.
 */
function AstuceExposer({ moi, children }: { moi: MonCompte; children: ReactNode }) {
  const ordinateur = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches
  const bienvenueVue = dejaVu(sujetBienvenue(moi.utilisateur.id, 'client'))
  return (
    <Astuce
      id="client-tableau-exposer"
      texte="Touchez ici pour demander un pro."
      cote="bas"
      alignement="debut"
      actif={Boolean(ordinateur) && bienvenueVue}
      className="flex [&>a]:flex-1"
    >
      {children}
    </Astuce>
  )
}

export function AccueilClient({ moi }: { moi: MonCompte }) {
  const { data: demandes, isPending, error } = useQuery(requeteDemandes)
  const { data: activite, isLoading: activiteEnAttente } = useQuery(requeteActivite)
  const { enAttente, fichiersDe } = useEnvoisDemandes()
  // « Devis envoyé » peut cacher un accord déjà donné : sans lire les devis, on demanderait au
  // client de revoir un devis qu'il a accepté.
  const aVerifier = (demandes ?? []).filter((d) => d.statut === 'DEVIS_ENVOYE')
  const devisLus = useQueries({ queries: aVerifier.map((d) => requeteDevisClient(d.id)) })
  const liste = (demandes ?? []).map((d) => {
    const rang = aVerifier.indexOf(d)
    return rang < 0 ? d : { ...d, statut: statutAffiche(d.statut, devisLus[rang]?.data ?? []) }
  })
  // Tant que le devis d'une demande se lit, on n'annonce rien : « Voir le devis » serait peut-être faux.
  const connues = liste.filter((d) => !devisLus[aVerifier.findIndex((v) => v.id === d.id)]?.isLoading)
  const totaux = { ...compteurs(liste), devisAVoir: compteurs(connues).devisAVoir }
  const aFaire = actionsAFaire(connues)
  const recentes = plusRecentes(demandes ?? [], 6)
  const devisAVoir = aFaire.filter(({ action }) => action === 'devis')
  const prenom = prenomDe(moi.utilisateur.nom)
  const maintenant = useMaintenant()

  return (
    <div className="space-y-6 lg:space-y-8">
      <header className="animate-apparition px-1">
        <p className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase first-letter:uppercase">
          {dateDuJour.format(maintenant)}
        </p>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight">Bonjour{prenom && ` ${prenom}`}</h1>
      </header>

      {/* Au téléphone, « À faire maintenant » passe avant l’activité : les colonnes s’effacent (`contents`). */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:items-start lg:gap-8">
        <div className="contents lg:col-span-8 lg:block lg:space-y-6">
          <div className="grid gap-4 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <Hero
                activite={activite?.client}
                enCours={demandes ? totaux.enCours : null}
                chargement={activiteEnAttente}
              />
            </div>
            <nav aria-label="Raccourcis" className="echelon grid grid-cols-2 gap-3 sm:gap-4 xl:col-span-2">
              <AstuceExposer moi={moi}>
                <Raccourci
                  libelle="Exposer un besoin"
                  icone={Plus}
                  teinte="rouge"
                  lien={{ to: '/client/demandes/nouvelle' }}
                />
              </AstuceExposer>
              <Raccourci
                libelle="Pros près de moi"
                icone={MapPinArea}
                teinte="bleu"
                lien={{ to: '/client/prestataires' }}
              />
              <Raccourci
                libelle="Mes demandes"
                icone={ClipboardText}
                teinte="violet"
                lien={{ to: '/client/demandes' }}
                valeur={demandes ? totaux.enCours : undefined}
              />
              <Raccourci
                libelle="Devis à voir"
                icone={Receipt}
                teinte="orange"
                lien={
                  devisAVoir.length === 1
                    ? { to: '/client/demandes/$demandeId', params: { demandeId: devisAVoir[0]!.demande.id } }
                    : { to: '/client/demandes' }
                }
                badge={totaux.devisAVoir}
                valeur={demandes ? 0 : undefined}
              />
            </nav>
          </div>

          <section className="order-2 space-y-2">
            {enAttente.length > 0 && (
              <ul className="space-y-3 pb-2">
                {enAttente.map((envoi) => (
                  <DemandeEnAttente key={envoi.cle_envoi} envoi={envoi} fichiers={fichiersDe(envoi)} />
                ))}
              </ul>
            )}
            {isPending && <Chargement lignes={3} />}
            {error && !demandes && <Alerte>{messageErreur(error)}</Alerte>}
            {demandes && demandes.length === 0 && enAttente.length === 0 && (
              <EtatVide
                mascotte
                titre="Aucune demande en cours"
                texte="Dites-nous ce qu’il vous faut : on trouve le bon pro."
                action={
                  <Link to="/client/demandes/nouvelle" className={variantesBouton({ variante: 'principal' })}>
                    <Plus className="size-4" weight="bold" aria-hidden /> Exposer un besoin
                  </Link>
                }
              />
            )}
            {recentes.length > 0 && (
              <ListeGroupee
                titre="Activité récente"
                action={
                  <Link
                    to="/client/demandes"
                    search={{ etat: 'toutes' }}
                    className="text-[15px] font-semibold text-primary hover:opacity-80"
                  >
                    Tout voir
                  </Link>
                }
              >
                {recentes.map((demande) => (
                  <LigneDemande key={demande.id} demande={demande} avecReference />
                ))}
              </ListeGroupee>
            )}
          </section>
        </div>

        <aside className="contents lg:col-span-4 lg:block lg:space-y-6">
          {aFaire.length > 0 && (
            <ListeGroupee titre="À faire maintenant" className="order-1">
              {aFaire.map(({ demande, action }) => (
                <LigneListe
                  key={demande.id}
                  icone={ICONES_ACTIONS[action].icone}
                  teinte={ICONES_ACTIONS[action].teinte}
                  titre={ACTIONS_CLIENT[action].libelle}
                  sousTitre={`${METIERS[demande.categorie]} · ${demande.reference}`}
                  lien={{ to: '/client/demandes/$demandeId', params: { demandeId: demande.id } }}
                />
              ))}
            </ListeGroupee>
          )}

          <section className="order-3 space-y-2" aria-labelledby="titre-services">
            <div className="flex min-h-7 items-end gap-2 px-4">
              <Sparkle className="size-4 text-primary" weight="fill" aria-hidden />
              <h2
                id="titre-services"
                className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase"
              >
                En un toucher
              </h2>
            </div>
            <ul className="grid grid-cols-4 gap-x-2 gap-y-4 rounded-2xl bg-card p-4 shadow-carte">
              {ICONES_METIERS.slice(0, 8).map(({ metier }) => (
                <li key={metier}>
                  <Link
                    to="/client/demandes/nouvelle"
                    search={{ categorie: metier }}
                    className="group flex flex-col items-center gap-1.5 rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <TuileMetier metier={metier} className="transition-transform duration-150 group-active:scale-90" />
                    <span className="w-full truncate text-[11px] font-semibold text-muted-foreground group-hover:text-foreground">
                      {METIERS[metier]}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
