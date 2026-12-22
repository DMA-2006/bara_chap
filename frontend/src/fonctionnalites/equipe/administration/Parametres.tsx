/**
 * Les paramètres métier, en tableau de bord : les rubriques à gauche (avec leur nombre de
 * réglages et « Modifiés »), une recherche, et les cartes rangées par rubrique. Toucher une carte
 * ouvre une feuille : la valeur en grand, − et +, un curseur entre les bornes que le back
 * impose, et « avant → après » avant d'enregistrer.
 */
import {
  CalendarCheck,
  Coins,
  DotsThreeCircle,
  Hourglass,
  Minus,
  PencilSimple,
  Plus,
  SlidersHorizontal,
  Target,
  type Icon,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'

import { CLE_PARAMETRES, modifierParametre, type Parametre, requeteParametres } from '@/api/administration'
import { messageErreur } from '@/api/erreurs'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { TEINTES, type Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { Feuille } from '@/composants/ui/feuille'
import { formaterDateHeure } from '@/lib/formats'
import { cn } from '@/lib/utils'

import {
  ajuster,
  avecCurseur,
  depuisSaisie,
  formaterParametre,
  libelleCourt,
  MESSAGE_SAISIE,
  messageBornes,
  PAS,
  type Rubrique,
  RUBRIQUES,
  rubriqueDuParametre,
  SUFFIXES,
  trierParametres,
  uniteDuParametre,
  versSaisie,
} from './valeurs-parametres'

const VISUELS: Readonly<Record<Rubrique, { icone: Icon; teinte: Teinte }>> = {
  prix: { icone: Coins, teinte: 'vert' },
  fonctionnement: { icone: CalendarCheck, teinte: 'bleu' },
  delais: { icone: Hourglass, teinte: 'orange' },
  objectifs: { icone: Target, teinte: 'violet' },
  autres: { icone: DotsThreeCircle, teinte: 'gris' },
}

type Filtre = Rubrique | 'tout' | 'modifies'

export function Parametres() {
  const { data: parametres, isPending, isError, error } = useQuery(requeteParametres)
  const [ouvert, setOuvert] = useState<Parametre | null>(null)
  const [filtre, setFiltre] = useState<Filtre>('tout')
  const [recherche, setRecherche] = useState('')
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <EnTetePage
        titre="Paramètres"
        sousTitre="Les règles de la plateforme. Un changement vaut pour les opérations suivantes."
        retour={{ to: '/equipe/administration', libelle: 'Administration' }}
      />
      {isPending ? (
        <Chargement lignes={4} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : (
        <TableauParametres
          parametres={parametres}
          filtre={filtre}
          surFiltre={setFiltre}
          recherche={recherche}
          surRecherche={setRecherche}
          surOuverture={setOuvert}
        />
      )}
      <Feuille
        ouverte={ouvert !== null}
        surFermeture={() => setOuvert(null)}
        titre={ouvert?.description || ouvert?.cle}
        description={ouvert?.modifie_le ? `Modifié le ${formaterDateHeure(ouvert.modifie_le)}` : 'Valeur d’origine'}
      >
        {ouvert && <FormulaireParametre key={ouvert.cle} parametre={ouvert} surFin={() => setOuvert(null)} />}
      </Feuille>
    </div>
  )
}

const sansAccents = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Le tableau de bord : à gauche (en haut au téléphone) les rubriques avec leur nombre de
 * réglages, et « Modifiés » ; à droite la recherche et les cartes, rangées par rubrique.
 */
function TableauParametres({
  parametres,
  filtre,
  surFiltre,
  recherche,
  surRecherche,
  surOuverture,
}: {
  parametres: Parametre[]
  filtre: Filtre
  surFiltre: (filtre: Filtre) => void
  recherche: string
  surRecherche: (texte: string) => void
  surOuverture: (parametre: Parametre) => void
}) {
  const modifies = parametres.filter((p) => p.modifie_le).length
  const cherche = sansAccents(recherche.trim())
  const garde = (p: Parametre) =>
    (filtre === 'tout' || (filtre === 'modifies' ? Boolean(p.modifie_le) : rubriqueDuParametre(p.cle) === filtre)) &&
    (!cherche || sansAccents(`${p.description} ${p.cle}`).includes(cherche))
  const rubriques = RUBRIQUES.map((r) => ({
    ...r,
    total: parametres.filter((p) => rubriqueDuParametre(p.cle) === r.rubrique).length,
    cartes: trierParametres(parametres.filter((p) => rubriqueDuParametre(p.cle) === r.rubrique && garde(p))),
  })).filter((r) => r.total > 0)
  const aucun = rubriques.every((r) => r.cartes.length === 0)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
      <nav
        aria-label="Rubriques"
        className="defile-x -mx-4 flex gap-2 px-4 pb-1 sm:mx-0 sm:px-0 lg:sticky lg:top-6 lg:flex-col lg:gap-1 lg:rounded-3xl lg:bg-card lg:p-2 lg:shadow-carte"
      >
        <BoutonRubrique
          actif={filtre === 'tout'}
          onClick={() => surFiltre('tout')}
          icone={SlidersHorizontal}
          teinte="marque"
          libelle="Tous les réglages"
          nombre={parametres.length}
        />
        {rubriques.map(({ rubrique, titre, total }) => (
          <BoutonRubrique
            key={rubrique}
            actif={filtre === rubrique}
            onClick={() => surFiltre(rubrique)}
            icone={VISUELS[rubrique].icone}
            teinte={VISUELS[rubrique].teinte}
            libelle={titre}
            nombre={total}
          />
        ))}
        <BoutonRubrique
          actif={filtre === 'modifies'}
          onClick={() => surFiltre('modifies')}
          icone={PencilSimple}
          teinte="rose"
          libelle="Modifiés"
          nombre={modifies}
        />
      </nav>

      <div className="min-w-0 space-y-6">
        <BarreRecherche
          value={recherche}
          onChange={surRecherche}
          placeholder="Chercher un réglage : acompte, relance, garantie…"
          libelle="Chercher un réglage"
        />
        {aucun ? (
          <p className="rounded-3xl bg-card p-8 text-center text-sm text-muted-foreground shadow-carte">
            {filtre === 'modifies' && !cherche
              ? 'Aucun réglage n’a encore été modifié : tout est à sa valeur d’origine.'
              : 'Aucun réglage ne correspond.'}
          </p>
        ) : (
          rubriques.map(({ rubrique, titre, aide, cartes }) =>
            cartes.length === 0 ? null : (
              <section key={rubrique} aria-labelledby={`rubrique-${rubrique}`} className="space-y-3">
                <div className="flex items-center gap-3">
                  <TuileIcone icone={VISUELS[rubrique].icone} teinte={VISUELS[rubrique].teinte} taille="sm" />
                  <div className="min-w-0">
                    <h2 id={`rubrique-${rubrique}`} className="leading-tight font-bold">
                      {titre}
                    </h2>
                    {aide && <p className="text-[13px] text-muted-foreground">{aide}</p>}
                  </div>
                </div>
                <ul className="echelon grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {cartes.map((p) => (
                    <li key={p.cle}>
                      <CarteParametre
                        parametre={p}
                        teinte={VISUELS[rubrique].teinte}
                        surOuverture={() => surOuverture(p)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )
        )}
      </div>
    </div>
  )
}

function BoutonRubrique({
  actif,
  onClick,
  icone,
  teinte,
  libelle,
  nombre,
}: {
  actif: boolean
  onClick: () => void
  icone: Icon
  teinte: Teinte
  libelle: string
  nombre: number
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full pr-3 pl-1.5 text-[14px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-12 lg:w-full lg:rounded-2xl lg:pr-3',
        actif
          ? 'bg-foreground text-background lg:bg-muted lg:text-foreground'
          : 'bg-card text-foreground shadow-carte hover:bg-muted/60 lg:shadow-none',
      )}
    >
      <TuileIcone icone={icone} teinte={teinte} taille="sm" />
      <span className="lg:flex-1 lg:text-left">{libelle}</span>
      <span
        className={cn(
          'rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums',
          actif ? 'bg-background/20 lg:bg-card' : 'bg-muted text-muted-foreground',
        )}
      >
        {nombre}
      </span>
    </button>
  )
}

function CarteParametre({
  parametre: p,
  teinte,
  surOuverture,
}: {
  parametre: Parametre
  teinte: Teinte
  surOuverture: () => void
}) {
  const unite = uniteDuParametre(p.cle)
  const { code, texte } = libelleCourt(p.description || p.cle)
  return (
    <button
      type="button"
      onClick={surOuverture}
      title={p.description || p.cle}
      className="group relative flex h-full w-full flex-col justify-between gap-4 overflow-hidden rounded-3xl bg-card p-4 text-left shadow-carte transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: TEINTES[teinte].teinte }} />
      <span className="flex items-start justify-between gap-2">
        <span className="text-[14px] leading-snug font-medium">{texte}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {code && (
            <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-bold text-muted-foreground">
              {code}
            </span>
          )}
          <PencilSimple
            className="size-4 text-muted-foreground opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
            aria-hidden
          />
        </span>
      </span>
      <span className="flex items-end justify-between gap-2">
        <span
          className="text-[28px] leading-none font-extrabold tracking-tight tabular-nums"
          style={{ color: TEINTES[teinte].texte }}
        >
          {formaterParametre(p.valeur, unite)}
        </span>
        {p.modifie_le && (
          <span className="rounded-full bg-primary-doux px-2 py-0.5 text-[11px] font-semibold text-primary">
            Modifié
          </span>
        )}
      </span>
    </button>
  )
}

function FormulaireParametre({ parametre, surFin }: { parametre: Parametre; surFin: () => void }) {
  const clientRequetes = useQueryClient()
  const unite = uniteDuParametre(parametre.cle)
  const { minimum, maximum } = parametre
  const [saisie, setSaisie] = useState(versSaisie(parametre.valeur, unite))
  const [erreurSaisie, setErreurSaisie] = useState<string>()
  const enregistrement = useMutation({
    mutationFn: (valeur: number) => modifierParametre(parametre.cle, valeur),
    onSuccess: (lu) => {
      clientRequetes.setQueryData<Parametre[]>(CLE_PARAMETRES, (liste) =>
        liste?.map((p) => (p.cle === lu.cle ? lu : p)),
      )
      surFin()
    },
  })

  const lue = depuisSaisie(saisie, unite)
  const changer = (valeur: number) => {
    setSaisie(versSaisie(ajuster(valeur, minimum, maximum), unite))
    setErreurSaisie(undefined)
  }
  const pas = PAS[unite]
  const courante = lue ?? parametre.valeur

  const soumettre = (e: FormEvent) => {
    e.preventDefault()
    if (lue === null) {
      setErreurSaisie(MESSAGE_SAISIE[unite])
      return
    }
    if (lue < minimum || lue > maximum) {
      setErreurSaisie(messageBornes(minimum, maximum, unite))
      return
    }
    setErreurSaisie(undefined)
    if (lue === parametre.valeur) surFin()
    else enregistrement.mutate(lue)
  }

  const suffixe = SUFFIXES[unite]
  const change = lue !== null && lue !== parametre.valeur
  return (
    <form onSubmit={soumettre} noValidate className="space-y-5">
      <div className="flex items-center justify-center gap-4">
        <BoutonPas
          libelle="Diminuer"
          icone={Minus}
          disabled={courante <= minimum}
          onClick={() => changer(courante - pas)}
        />
        <output aria-live="polite" className="min-w-[8ch] text-center text-4xl font-bold tabular-nums tracking-tight">
          {lue === null ? '—' : formaterParametre(lue, unite)}
        </output>
        <BoutonPas
          libelle="Augmenter"
          icone={Plus}
          disabled={courante >= maximum}
          onClick={() => changer(courante + pas)}
        />
      </div>
      {avecCurseur(minimum, maximum, unite) && (
        <div className="space-y-1">
          <input
            type="range"
            aria-label="Choisir la valeur"
            min={minimum}
            max={maximum}
            step={pas}
            value={ajuster(courante, minimum, maximum)}
            onChange={(e) => changer(Number(e.target.value))}
            className="w-full accent-primary"
          />
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <span>{formaterParametre(minimum, unite)}</span>
            <span>{formaterParametre(maximum, unite)}</span>
          </div>
        </div>
      )}
      <Champ
        libelle={suffixe ? `Nouvelle valeur (${suffixe})` : 'Nouvelle valeur'}
        inputMode={unite === 'taux' ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        erreur={erreurSaisie}
        aide={messageBornes(minimum, maximum, unite)}
      />
      <p
        className={cn(
          'rounded-2xl px-4 py-3 text-center text-sm',
          change ? 'bg-primary-doux text-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        {change ? (
          <>
            {formaterParametre(parametre.valeur, unite)} → <strong>{formaterParametre(lue, unite)}</strong>
          </>
        ) : (
          `Actuellement : ${formaterParametre(parametre.valeur, unite)}`
        )}
      </p>
      {enregistrement.isError && <Alerte>{messageErreur(enregistrement.error)}</Alerte>}
      <Bouton type="submit" taille="grande" className="w-full" disabled={enregistrement.isPending}>
        {enregistrement.isPending ? 'Enregistrement…' : 'Enregistrer'}
      </Bouton>
    </form>
  )
}

function BoutonPas({
  libelle,
  icone: Icone,
  disabled,
  onClick,
}: {
  libelle: string
  icone: Icon
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={libelle}
      disabled={disabled}
      onClick={onClick}
      className="grid size-12 shrink-0 place-items-center rounded-full bg-muted text-foreground transition hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-95 disabled:opacity-40"
    >
      <Icone className="size-5" weight="bold" aria-hidden />
    </button>
  )
}
