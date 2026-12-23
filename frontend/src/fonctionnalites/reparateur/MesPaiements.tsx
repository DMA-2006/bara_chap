/**
 * Les paiements du prestataire (v6) : le reste à recevoir en grand, le numéro où arrivent les
 * gains, les missions encore dues (barre payé / dû), puis l'historique regroupé par mois.
 * Onglet, recherche et page vivent dans l'adresse (voir `adresse-listes.ts`).
 */
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CaretRight, DeviceMobile, HourglassMedium, MinusCircle } from '@phosphor-icons/react'

import { messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import { MOYENS_PAIEMENT, OBJETS_PAIEMENT } from '@/api/paiements'
import { requetePaiements } from '@/api/reparateur'
import type { Schema } from '@/api/types'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { CarteHero } from '@/composants/CarteHero'
import { LogoOperateur, PileOperateurs } from '@/composants/Operateurs'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { ListeCarte } from '@/composants/ui/carte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { pageAdresse, usePagination } from '@/composants/ui/paginer'
import { ZonePaginee } from '@/composants/ui/pagination'
import { BarreReglement, GroupeMois, LigneArgent, Montant } from '@/fonctionnalites/finances/elements'
import { operateurProbable } from '@/fonctionnalites/finances/operateurs'
import { formaterNombre, grouperParMois } from '@/fonctionnalites/finances/periodes'
import { formaterTelephone } from '@/lib/formats'
import { cn } from '@/lib/utils'

import { ONGLETS_PAIEMENTS, type OngletPaiements, type RecherchePaiements } from './adresse-listes'
import { normaliser } from './filtres-opportunites'
import { PleineLargeur } from './PleineLargeur'

type Mouvement = {
  cle: string
  genre: 'recus' | 'retenues'
  titre: string
  detail: string
  montant: number
  moyen?: Schema<'Moyen'>
  date: string
}

function mouvements(data: Schema<'MesPaiements'>): Mouvement[] {
  return [
    ...data.paiements.map((p): Mouvement => ({
      cle: `p-${p.id}`,
      genre: 'recus',
      titre: OBJETS_PAIEMENT[p.objet],
      detail: `${MOYENS_PAIEMENT[p.moyen]} · ${p.reference}`,
      montant: p.montant,
      moyen: p.moyen,
      date: p.cree_le,
    })),
    ...data.retenues.map((r, i): Mouvement => ({
      cle: `r-${r.reference}-${i}`,
      genre: 'retenues',
      titre: r.motif,
      detail: `${r.reference} · retenue`,
      montant: r.montant,
      date: r.cree_le,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))
}

/** Où arrivent les gains : l'opérateur reconnu au numéro, le numéro, « Changer ». */
function NumeroGains({ className }: { className?: string }) {
  const { data: moi } = useQuery(requeteMoi)
  const numero = moi?.reparateur?.numero_paiement
  const operateur = operateurProbable(numero)
  return (
    <Link
      to="/reparateur/numero-paiement"
      className={cn(
        'group flex items-center gap-3.5 rounded-2xl bg-card p-4 shadow-carte transition-colors hover:bg-muted/40 sm:p-5',
        className,
      )}
    >
      {operateur ? (
        <LogoOperateur moyen={operateur} className="size-12" />
      ) : numero ? (
        <TuileIcone icone={DeviceMobile} teinte="vert" />
      ) : (
        <PileOperateurs />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted-foreground">Mes gains arrivent sur</span>
        <span className="block truncate text-[17px] font-bold tabular-nums">
          {numero ? formaterTelephone(numero) : 'Ajouter un numéro'}
        </span>
      </span>
      <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-primary">
        Changer
        <CaretRight className="size-4 transition-transform group-hover:translate-x-0.5" weight="bold" aria-hidden />
      </span>
    </Link>
  )
}

function Onglets({ actif, surChoix }: { actif: OngletPaiements; surChoix: (onglet: OngletPaiements) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Type"
      className="flex gap-1 rounded-full bg-muted p-1 @4xl:grid @4xl:grid-cols-2 @4xl:rounded-[22px]"
    >
      {(Object.keys(ONGLETS_PAIEMENTS) as OngletPaiements[]).map((o) => (
        <button
          key={o}
          type="button"
          role="tab"
          aria-selected={actif === o}
          onClick={() => surChoix(o)}
          className={cn(
            'h-10 min-w-0 flex-1 truncate rounded-full px-2 text-[13px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            actif === o ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {ONGLETS_PAIEMENTS[o]}
        </button>
      ))}
    </div>
  )
}

export function MesPaiements({
  recherche,
  surRecherche,
}: {
  recherche: RecherchePaiements
  surRecherche: (recherche: RecherchePaiements) => void
}) {
  const { data, isPending, error } = useQuery(requetePaiements)
  const onglet: OngletPaiements = recherche.onglet ?? 'tout'
  const texte = recherche.q ?? ''
  const changer = (suite: RecherchePaiements) => surRecherche({ ...recherche, page: undefined, ...suite })
  const effacer = () => surRecherche({})

  const mots = normaliser(texte).split(/\s+/).filter(Boolean)
  const correspond = (contenu: string) => mots.every((mot) => normaliser(contenu).includes(mot))
  const dus = (data?.a_recevoir ?? []).filter(
    (l) => (onglet === 'tout' || onglet === 'a_recevoir') && correspond(`mission ${l.reference}`),
  )
  const historique = (data ? mouvements(data) : []).filter(
    (m) => (onglet === 'tout' || m.genre === onglet) && correspond(`${m.titre} ${m.detail}`),
  )
  const { tranche, mode } = usePagination(historique, recherche.page)
  const groupes = grouperParMois(
    tranche.elements,
    (m) => m.date,
    (m) => (m.genre === 'recus' ? m.montant : -m.montant),
  )

  const reste = data?.a_recevoir.reduce((somme, ligne) => somme + ligne.reste, 0) ?? 0
  const recu = data?.paiements.reduce((somme, paiement) => somme + paiement.montant, 0) ?? 0
  const vide = data && data.a_recevoir.length + data.paiements.length + data.retenues.length === 0

  return (
    <PleineLargeur className="@container space-y-6">
      <EnTetePage titre="Mes paiements" retour={{ to: '/reparateur', libelle: 'Accueil' }} />
      {isPending && <Chargement lignes={6} />}
      {!data && error && <Alerte>{messageErreur(error)}</Alerte>}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-12 @4xl:gap-6">
            <CarteHero
              className="@4xl:col-span-8"
              titre="Reste à recevoir"
              valeur={<Montant valeur={reste} />}
              sousTitre={
                data.a_recevoir.length > 0
                  ? `Sur ${data.a_recevoir.length} mission${data.a_recevoir.length > 1 ? 's' : ''}`
                  : 'Tout est réglé'
              }
            >
              <dl className="flex flex-wrap gap-2">
                <div className="rounded-full bg-white/18 px-3.5 py-1.5 text-sm ring-1 ring-white/25 ring-inset">
                  <dt className="inline text-white/80">Reçu </dt>
                  <dd className="inline font-bold">
                    <Montant valeur={recu} ton="normal" className="text-white" />
                  </dd>
                </div>
                {data.solde_retenues > 0 && (
                  <div className="rounded-full bg-white/18 px-3.5 py-1.5 text-sm ring-1 ring-white/25 ring-inset">
                    <dt className="inline text-white/80">Retenues </dt>
                    <dd className="inline font-bold">
                      <Montant valeur={data.solde_retenues} className="text-white" />
                    </dd>
                  </div>
                )}
              </dl>
            </CarteHero>
            <NumeroGains className="@4xl:col-span-4 @4xl:flex-col @4xl:items-start @4xl:justify-between @4xl:p-6" />
          </div>

          {vide ? (
            <EtatVide illustration="money-bag" titre="Aucun paiement pour l’instant." />
          ) : (
            <div className="grid grid-cols-1 gap-6 @4xl:grid-cols-12 @4xl:items-start">
              <div className="space-y-3 @4xl:sticky @4xl:top-6 @4xl:col-span-4">
                <BarreRecherche
                  value={texte}
                  onChange={(q) => changer({ q: q.trim() ? q : undefined })}
                  delai={250}
                  placeholder="Référence, motif…"
                />
                <Onglets actif={onglet} surChoix={(o) => changer({ onglet: o === 'tout' ? undefined : o })} />
              </div>

              <div className="min-w-0 space-y-6 @4xl:col-span-8">
                {dus.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="px-4 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
                      À recevoir
                    </h3>
                    <ListeCarte className="echelon">
                      {dus.map((l) => (
                        <LigneArgent
                          key={l.demande_id}
                          visuel={<TuileIcone icone={HourglassMedium} teinte="orange" />}
                          titre={l.reference}
                          detail={
                            l.retenu > 0
                              ? `Payé ${formaterNombre(l.paye)} · retenu ${formaterNombre(l.retenu)}`
                              : `Mission de ${formaterNombre(l.du)} F CFA`
                          }
                          montant={l.reste}
                          enDessous={<BarreReglement paye={l.paye + l.retenu} du={l.du} />}
                        />
                      ))}
                    </ListeCarte>
                  </section>
                )}

                {historique.length > 0 && (
                  <ZonePaginee
                    tranche={tranche}
                    mode={mode}
                    nom="mouvements"
                    surPage={(page) => surRecherche({ ...recherche, page: pageAdresse(page) })}
                  >
                    <div className="space-y-6">
                      {groupes.map((groupe) => (
                        <GroupeMois
                          key={groupe.cle}
                          titre={groupe.titre}
                          total={groupe.total}
                          signeTotal={groupe.total >= 0 ? '+' : '−'}
                        >
                          {groupe.elements.map((m) => (
                            <LigneArgent
                              key={m.cle}
                              visuel={
                                m.moyen ? (
                                  <LogoOperateur moyen={m.moyen} />
                                ) : (
                                  <TuileIcone icone={MinusCircle} teinte="rouge" />
                                )
                              }
                              titre={m.titre}
                              detail={m.detail}
                              montant={m.montant}
                              signe={m.genre === 'recus' ? '+' : '−'}
                              ton={m.genre === 'recus' ? 'entrant' : 'sortant'}
                              date={m.date}
                            />
                          ))}
                        </GroupeMois>
                      ))}
                    </div>
                  </ZonePaginee>
                )}

                {dus.length === 0 && historique.length === 0 && (
                  <EtatVide
                    illustration="magnifying-glass-tilted-left"
                    titre="Rien ne correspond."
                    action={
                      <Bouton variante="contour" onClick={effacer}>
                        Effacer les filtres
                      </Bouton>
                    }
                  />
                )}
              </div>
            </div>
          )}
        </>
      )}
    </PleineLargeur>
  )
}
