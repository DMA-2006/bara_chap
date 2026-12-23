/**
 * Tableau de bord du client, façon app iOS : un grand « Bonjour Awa », le widget héros en
 * dégradé (dépenses du mois et rosace des 6 derniers mois), les anneaux « Mes demandes »
 * (en cours, devis à voir, travaux terminés), deux raccourcis, ce qui attend une action, la
 * répartition des demandes par service, puis l'activité récente. Sur ordinateur : un bento en
 * deux colonnes ; au téléphone, une pile dans l'ordre d'importance.
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, type LinkProps } from '@tanstack/react-router'
import { CheckCircle, type Icon, MapPinArea, Plus, Receipt, Sparkle, FileText } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { type ActiviteClient, libelleMois, requeteActivite } from '@/api/activite-client'
import { type Demande, METIERS, requeteDemandes } from '@/api/demandes'
import { requeteDevisClient, statutAffiche } from '@/api/devis-client'
import { messageErreur } from '@/api/erreurs'
import type { MonCompte } from '@/api/types'
import { CarteHero } from '@/composants/CarteHero'
import { Anneaux } from '@/composants/graphiques/Anneaux'
import { CarteGraphique } from '@/composants/graphiques/CarteGraphique'
import { ChiffreAnime } from '@/composants/graphiques/ChiffreAnime'
import { Donut } from '@/composants/graphiques/Donut'
import { fraction } from '@/composants/graphiques/geometrie'
import { Rosace } from '@/composants/graphiques/Rosace'
import { SqueletteGraphique } from '@/composants/graphiques/SqueletteGraphique'
import { ICONES_METIERS, styleMetier } from '@/composants/icones-metiers'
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
import {
  type ActionClient,
  ACTIONS_CLIENT,
  actionsAFaire,
  type Compteurs,
  compteurs,
  parService,
  plusRecentes,
  prenomDe,
} from './tableau-de-bord'

const ICONES_ACTIONS: Readonly<Record<ActionClient, { icone: Icon; teinte: Teinte }>> = {
  devis: { icone: Receipt, teinte: 'orange' },
  valider: { icone: CheckCircle, teinte: 'vert' },
  facture: { icone: FileText, teinte: 'indigo' },
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })
const montantCompact = (n: number) => `${compact.format(n).replace(/\u202f/g, '\u00a0')}\u00a0F`

const dateDuJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Le widget héros : dépenses du mois s'il y en a eu, sinon les demandes en cours. */
function Hero({ activite, enCours }: { activite: ActiviteClient | null | undefined; enCours: number | null }) {
  const series = activite?.series ?? []
  const courant = series.at(-1)
  // Le compte de la liste d'abord : le même que l'anneau « En cours ».
  const nombre = enCours ?? activite?.demandes_en_cours ?? null
  const mois = series.map((m) => libelleMois(m.mois).replace('.', ''))

  if (activite && courant && series.some((m) => m.depenses > 0)) {
    return (
      <CarteHero
        titre="Dépensé ce mois-ci"
        valeur={<ChiffreAnime valeur={courant.depenses} format={montant} />}
        sousTitre={nombre === null ? undefined : `${pluriel(nombre, 'demande')} en cours`}
        className="h-full"
        cote={
          <Rosace
            variante="sombre"
            titre="Dépenses des 6 derniers mois, en francs CFA"
            donnees={series.map((m, i) => ({ libelle: mois[i] ?? '', valeur: m.depenses }))}
            format={montantCompact}
          />
        }
      />
    )
  }

  return (
    <CarteHero
      titre="Demandes en cours"
      valeur={
        nombre === null ? (
          <span
            className="inline-block h-11 w-16 animate-pulse rounded-xl bg-white/20 align-middle"
            aria-label="Chargement…"
          />
        ) : (
          <ChiffreAnime valeur={nombre} />
        )
      }
      sousTitre={nombre ? 'On s’occupe de tout.' : 'Un besoin ? On trouve le bon pro.'}
      className="h-full"
      cote={
        activite && series.some((m) => m.demandes > 0) ? (
          <Rosace
            variante="sombre"
            titre="Demandes créées ces 6 derniers mois"
            donnees={series.map((m, i) => ({ libelle: mois[i] ?? '', valeur: m.demandes }))}
          />
        ) : undefined
      }
    />
  )
}

/** Les trois anneaux : en cours, devis à voir, travaux terminés, chacun sur le total des demandes. */
function AnneauxDemandes({ totaux, lienDevis }: { totaux: Compteurs | null; lienDevis: LinkProps }) {
  return (
    <CarteGraphique
      titre="Mes demandes"
      action={{ libelle: 'Tout voir', lien: { to: '/client/demandes', search: { etat: 'toutes' } } }}
      retard={60}
      className="h-full"
    >
      {totaux === null ? (
        <SqueletteGraphique />
      ) : (
        <Anneaux
          titre="Mes demandes, sur le total"
          centre={
            <>
              <ChiffreAnime valeur={totaux.total} className="text-[22px] leading-none font-extrabold tracking-tight" />
              <span className="mt-0.5 text-[11px] font-semibold text-muted-foreground">au total</span>
            </>
          }
          anneaux={[
            {
              libelle: 'En cours',
              part: fraction(totaux.enCours, totaux.total),
              couleur: TEINTES.bleu.teinte,
              valeur: String(totaux.enCours),
              lien: { to: '/client/demandes' },
            },
            {
              libelle: 'Devis à voir',
              part: fraction(totaux.devisAVoir, totaux.total),
              couleur: TEINTES.orange.teinte,
              valeur: String(totaux.devisAVoir),
              lien: lienDevis,
            },
            {
              libelle: 'Travaux terminés',
              part: fraction(totaux.terminees, totaux.total),
              couleur: TEINTES.vert.teinte,
              valeur: String(totaux.terminees),
              lien: { to: '/client/demandes', search: { etat: 'toutes' } },
            },
          ]}
        />
      )}
    </CarteGraphique>
  )
}

/** La répartition des demandes par service ; chaque service ouvre la liste filtrée. */
function DonutServices({ demandes }: { demandes: readonly Demande[] }) {
  const services = parService(demandes)
  return (
    <CarteGraphique titre="Par service" retard={120}>
      <Donut
        titre="Mes demandes par service"
        centre={
          <>
            <span className="text-[22px] leading-none font-extrabold tracking-tight tabular-nums">
              {services.length}
            </span>
            <span className="mt-0.5 text-[11px] font-semibold text-muted-foreground">
              service{services.length > 1 ? 's' : ''}
            </span>
          </>
        }
        parts={services.map(({ metier, nombre }) => ({
          libelle: METIERS[metier],
          valeur: nombre,
          couleur: styleMetier(metier).teinte,
          lien: { to: '/client/demandes', search: { etat: 'toutes', service: metier } },
        }))}
      />
    </CarteGraphique>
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
  const { data: activite } = useQuery(requeteActivite)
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
  const lectureDevis = devisLus.some((q) => q.isLoading)
  const connues = liste.filter((d) => !devisLus[aVerifier.findIndex((v) => v.id === d.id)]?.isLoading)
  const totaux = demandes && !lectureDevis ? { ...compteurs(liste), devisAVoir: compteurs(connues).devisAVoir } : null
  const aFaire = actionsAFaire(connues)
  const recentes = plusRecentes(demandes ?? [], 6)
  const devisAVoir = aFaire.filter(({ action }) => action === 'devis')
  const lienDevis: LinkProps =
    devisAVoir.length === 1
      ? { to: '/client/demandes/$demandeId', params: { demandeId: devisAVoir[0]!.demande.id } }
      : { to: '/client/demandes' }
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

      {/* Au téléphone, les colonnes s’effacent (`contents`) et `order` range les blocs par importance. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="contents lg:col-span-7 lg:flex lg:flex-col lg:gap-6">
          <div className="order-1 animate-apparition">
            <Hero activite={activite?.client} enCours={demandes ? (totaux?.enCours ?? null) : null} />
          </div>

          <nav aria-label="Raccourcis" className="echelon order-2 grid grid-cols-2 gap-3 sm:gap-4">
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
          </nav>

          <section className="order-6 space-y-2">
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

        <aside className="contents lg:col-span-5 lg:flex lg:flex-col lg:gap-6">
          {aFaire.length > 0 && (
            <ListeGroupee titre="À faire maintenant" className="order-3">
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

          {(isPending || (demandes && demandes.length > 0)) && (
            <div className="order-4">
              <AnneauxDemandes totaux={totaux} lienDevis={lienDevis} />
            </div>
          )}

          {demandes && demandes.length > 0 && (
            <div className="order-5">
              <DonutServices demandes={demandes} />
            </div>
          )}

          <section className="order-7 space-y-2" aria-labelledby="titre-services">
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
