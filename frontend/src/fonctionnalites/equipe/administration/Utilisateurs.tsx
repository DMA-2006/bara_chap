/**
 * Tous les comptes de la plateforme : un compteur par rôle (qui sert aussi de filtre), une
 * recherche par nom, e-mail ou téléphone, et la liste (en tableau sur grand écran). L'administrateur y ajoute un membre de
 * l'équipe (opérateur ou administrateur), renomme un compte, le désactive ou le réactive.
 * Désactiver ferme aussitôt toutes ses connexions ; le back refuse qu'on se désactive soi-même.
 */
import { zodResolver } from '@hookform/resolvers/zod'
import {
  CaretRight,
  Headset,
  type Icon,
  Plus,
  ShieldStar,
  Storefront,
  UserCircle,
  UsersThree,
  Wrench,
} from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import {
  CLE_UTILISATEURS,
  creerPersonnel,
  LIBELLES_ROLES,
  modifierUtilisateur,
  requeteComptesUtilisateurs,
  requeteUtilisateurs,
  type UtilisateurAdmin,
} from '@/api/administration'
import { ErreurApi, messageErreur } from '@/api/erreurs'
import { requeteMoi } from '@/api/moi'
import type { Role } from '@/api/types'
import { Avatar } from '@/composants/Avatar'
import { BarreRecherche } from '@/composants/BarreRecherche'
import { TEINTES, type Teinte } from '@/composants/teintes'
import { TuileIcone } from '@/composants/TuileIcone'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ, Choix } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'
import { Feuille } from '@/composants/ui/feuille'
import { Pastille } from '@/composants/ui/pastille'
import { formaterDate, formaterDateHeure, formaterTelephone } from '@/lib/formats'
import { cn } from '@/lib/utils'
import { champCourriel, champTelephone, champTexte, normaliserTelephone } from '@/lib/validation'

import { PagesServeur } from './PagesServeur'

const FILTRES: readonly { role: Role | undefined; libelle: string; icone: Icon; teinte: Teinte }[] = [
  { role: undefined, libelle: 'Tous', icone: UsersThree, teinte: 'marque' },
  { role: 'client', libelle: 'Clients', icone: Storefront, teinte: 'bleu' },
  { role: 'reparateur', libelle: 'Réparateurs', icone: Wrench, teinte: 'orange' },
  { role: 'operateur', libelle: 'Opérateurs', icone: Headset, teinte: 'violet' },
  { role: 'admin', libelle: 'Administrateurs', icone: ShieldStar, teinte: 'vert' },
]

const TEINTE_DU_ROLE: Readonly<Record<Role, Teinte>> = {
  client: 'bleu',
  reparateur: 'orange',
  operateur: 'violet',
  admin: 'vert',
}

export function Utilisateurs() {
  const [role, setRole] = useState<Role | undefined>()
  const [recherche, setRecherche] = useState('')
  const [page, setPage] = useState(1)
  const [fiche, setFiche] = useState<UtilisateurAdmin | null>(null)
  const [ajout, setAjout] = useState(false)
  const [annonce, setAnnonce] = useState<string>()
  const { data, isPending, isError, error, isPlaceholderData } = useQuery(requeteUtilisateurs(role, page, recherche))
  const { data: comptes } = useQuery(requeteComptesUtilisateurs)

  const filtrer = (nouveau: Role | undefined) => {
    setRole(nouveau)
    setPage(1)
  }
  const chercher = (texte: string) => {
    setRecherche(texte)
    setPage(1)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <EnTetePage
        titre="Utilisateurs"
        sousTitre="Tous les comptes : clients, réparateurs et équipe BARA’CHAP."
        retour={{ to: '/equipe/administration', libelle: 'Administration' }}
        actions={
          <Bouton onClick={() => setAjout(true)}>
            <Plus className="size-4" weight="bold" aria-hidden /> Ajouter à l’équipe
          </Bouton>
        }
      />
      <div
        role="radiogroup"
        aria-label="Rôle"
        className="defile-x -mx-4 flex gap-2.5 px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0"
      >
        {FILTRES.map((f) => {
          const choisi = role === f.role
          const nombre = f.role ? comptes?.par_role[f.role] : comptes?.total
          return (
            <button
              key={f.libelle}
              type="button"
              role="radio"
              aria-checked={choisi}
              aria-label={f.libelle}
              onClick={() => filtrer(f.role)}
              className={cn(
                'flex min-w-34 shrink-0 flex-col gap-2 rounded-3xl p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-w-0',
                choisi
                  ? 'bg-foreground text-background shadow-flottant'
                  : 'bg-card text-foreground shadow-carte hover:-translate-y-0.5',
              )}
            >
              <span className="flex items-center justify-between">
                <TuileIcone icone={f.icone} teinte={f.teinte} taille="sm" />
                <span className="text-[26px] leading-none font-extrabold tabular-nums">{nombre ?? '–'}</span>
              </span>
              <span
                className={cn('text-[13px] font-semibold', choisi ? 'text-background/80' : 'text-muted-foreground')}
              >
                {f.libelle}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <BarreRecherche
          value={recherche}
          onChange={chercher}
          delai={300}
          placeholder="Nom, e-mail ou téléphone…"
          libelle="Chercher un compte"
          className="w-full sm:max-w-md"
        />
        {comptes && comptes.desactives > 0 && (
          <p className="text-[13px] text-muted-foreground">
            {comptes.desactives} compte{comptes.desactives > 1 ? 's' : ''} désactivé{comptes.desactives > 1 ? 's' : ''}
          </p>
        )}
      </div>

      {annonce && (
        <p role="status" className="rounded-2xl bg-succes/12 px-4 py-3 text-sm font-medium text-succes-fonce">
          {annonce}
        </p>
      )}
      {isPending ? (
        <Chargement lignes={5} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : data.elements.length === 0 ? (
        <EtatVide
          icone={UserCircle}
          titre="Aucun compte"
          texte={
            recherche.trim()
              ? 'Aucun compte ne correspond à cette recherche.'
              : 'Aucun compte ne correspond à ce filtre.'
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-3xl bg-card shadow-carte">
            <div
              aria-hidden
              className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_9rem_8rem_1rem] gap-4 border-b border-border/70 px-5 py-2.5 text-[12px] font-semibold text-muted-foreground md:grid"
            >
              <span>Compte</span>
              <span>Téléphone</span>
              <span>Rôle</span>
              <span>Inscrit le</span>
              <span />
            </div>
            <ul className="echelon">
              {data.elements.map((u) => (
                <LigneUtilisateur key={u.id} utilisateur={u} surOuverture={() => setFiche(u)} />
              ))}
            </ul>
          </div>
          <PagesServeur page={page} suite={data.suite} chargement={isPlaceholderData} surPage={setPage} />
        </>
      )}

      <Feuille ouverte={fiche !== null} surFermeture={() => setFiche(null)} titre={fiche?.nom}>
        {fiche && <FicheUtilisateur key={fiche.id} utilisateur={fiche} surModification={setFiche} />}
      </Feuille>
      <Feuille
        ouverte={ajout}
        surFermeture={() => setAjout(false)}
        titre="Ajouter à l’équipe"
        description="Un opérateur traite les demandes ; un administrateur règle aussi la plateforme."
      >
        {ajout && (
          <FormulairePersonnel
            surCreation={(cree) => {
              setAjout(false)
              setAnnonce(
                `Compte ${LIBELLES_ROLES[cree.role].toLowerCase()} créé pour ${cree.nom}. Connexion avec ${cree.email} : « Mot de passe oublié » permet de choisir le mot de passe.`,
              )
            }}
          />
        )}
      </Feuille>
    </div>
  )
}

function LigneUtilisateur({
  utilisateur: u,
  surOuverture,
}: {
  utilisateur: UtilisateurAdmin
  surOuverture: () => void
}) {
  return (
    <li className="border-t border-border/60 first:border-t-0">
      <button
        type="button"
        onClick={surOuverture}
        className={cn(
          'grid w-full grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_9rem_8rem_1rem] md:gap-4 md:px-5',
          !u.actif && 'opacity-60',
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <span className="relative shrink-0">
            <Avatar nom={u.nom} />
            <span
              aria-hidden
              className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full ring-2 ring-card"
              style={{ background: u.actif ? TEINTES[TEINTE_DU_ROLE[u.role]].teinte : '#9CA3AF' }}
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold">{u.nom}</span>
            <span className="block truncate text-[13px] text-muted-foreground">{u.email}</span>
          </span>
        </span>
        <span className="hidden truncate text-[13px] text-muted-foreground tabular-nums md:block">
          {formaterTelephone(u.telephone)}
        </span>
        <span>
          <PastilleCompte utilisateur={u} />
        </span>
        <span className="hidden text-[13px] text-muted-foreground md:block">
          {formaterDate(u.cree_le.slice(0, 10))}
        </span>
        <CaretRight className="size-4 text-muted-foreground" weight="bold" aria-hidden />
      </button>
    </li>
  )
}

function PastilleCompte({ utilisateur }: { utilisateur: UtilisateurAdmin }) {
  if (!utilisateur.actif) return <Pastille ton="erreur">Désactivé</Pastille>
  const teinte = TEINTES[TEINTE_DU_ROLE[utilisateur.role]]
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold', teinte.doux)}
      style={{ color: teinte.texte }}
    >
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: teinte.teinte }} />
      {LIBELLES_ROLES[utilisateur.role]}
    </span>
  )
}

/** Remplace le compte modifié dans toutes les pages en cache, sans recharger la liste. */
function useMiseAJourListe() {
  const clientRequetes = useQueryClient()
  return (lu: UtilisateurAdmin) =>
    clientRequetes.setQueriesData<{ elements: UtilisateurAdmin[]; suite: boolean }>(
      { queryKey: CLE_UTILISATEURS },
      (page) => page && { ...page, elements: page.elements.map((u) => (u.id === lu.id ? lu : u)) },
    )
}

function FicheUtilisateur({
  utilisateur,
  surModification,
}: {
  utilisateur: UtilisateurAdmin
  surModification: (lu: UtilisateurAdmin) => void
}) {
  const { data: moi } = useQuery(requeteMoi)
  const clientRequetes = useQueryClient()
  const mettreAJour = useMiseAJourListe()
  const [nom, setNom] = useState(utilisateur.nom)
  const modification = useMutation({
    mutationFn: (changements: { nom?: string; actif?: boolean }) => modifierUtilisateur(utilisateur.id, changements),
    onSuccess: (lu) => {
      mettreAJour(lu)
      surModification(lu)
      void clientRequetes.invalidateQueries({ queryKey: requeteComptesUtilisateurs.queryKey })
    },
  })
  const soiMeme = moi?.utilisateur.id === utilisateur.id
  const nomSaisi = nom.trim()

  const renommer = (e: FormEvent) => {
    e.preventDefault()
    if (nomSaisi && nomSaisi !== utilisateur.nom) modification.mutate({ nom: nomSaisi })
  }

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <Info terme="Rôle" valeur={LIBELLES_ROLES[utilisateur.role]} />
        <Info terme="État" valeur={utilisateur.actif ? 'Actif' : 'Désactivé'} />
        <Info terme="E-mail" valeur={utilisateur.email} large />
        <Info terme="Téléphone" valeur={formaterTelephone(utilisateur.telephone)} />
        <Info terme="Créé le" valeur={formaterDateHeure(utilisateur.cree_le)} />
      </dl>
      <form onSubmit={renommer} noValidate className="flex items-end gap-2">
        <div className="flex-1">
          <Champ libelle="Nom" value={nom} maxLength={120} onChange={(e) => setNom(e.target.value)} />
        </div>
        <Bouton
          type="submit"
          variante="contour"
          disabled={!nomSaisi || nomSaisi === utilisateur.nom || modification.isPending}
        >
          Renommer
        </Bouton>
      </form>
      {modification.isError && <Alerte>{messageErreur(modification.error)}</Alerte>}
      {soiMeme ? (
        <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          C’est votre compte : vous ne pouvez pas le désactiver.
        </p>
      ) : utilisateur.actif ? (
        <div className="space-y-2">
          <Bouton
            variante="danger"
            className="w-full"
            disabled={modification.isPending}
            onClick={() => modification.mutate({ actif: false })}
          >
            Désactiver le compte
          </Bouton>
          <p className="text-center text-[13px] text-muted-foreground">
            Toutes ses connexions sont fermées aussitôt. Rien n’est effacé.
          </p>
        </div>
      ) : (
        <Bouton
          className="w-full"
          disabled={modification.isPending}
          onClick={() => modification.mutate({ actif: true })}
        >
          Réactiver le compte
        </Bouton>
      )}
    </div>
  )
}

function Info({ terme, valeur, large = false }: { terme: string; valeur: string; large?: boolean }) {
  return (
    <div className={cn('min-w-0', large && 'col-span-2')}>
      <dt className="text-xs text-muted-foreground">{terme}</dt>
      <dd className="truncate font-medium">{valeur}</dd>
    </div>
  )
}

/** Le message commun parle à quelqu'un qui s'inscrit ; ici, c'est l'administrateur qui saisit. */
function messageCreation(erreur: unknown): string {
  return erreur instanceof ErreurApi && erreur.code === 'email_deja_utilise'
    ? 'Cette adresse e-mail a déjà un compte sur la plateforme.'
    : messageErreur(erreur)
}

const ROLES_EQUIPE = { operateur: 'Opérateur', admin: 'Administrateur' } as const

const schemaPersonnel = z.object({
  nom: champTexte(120, 'Le nom'),
  email: champCourriel,
  telephone: champTelephone.transform((valeur) => normaliserTelephone(valeur) ?? valeur),
  role: z.enum(['operateur', 'admin']),
})

type SaisiePersonnel = z.input<typeof schemaPersonnel>

function FormulairePersonnel({ surCreation }: { surCreation: (cree: UtilisateurAdmin) => void }) {
  const clientRequetes = useQueryClient()
  const formulaire = useForm<SaisiePersonnel, unknown, z.output<typeof schemaPersonnel>>({
    resolver: zodResolver(schemaPersonnel),
    defaultValues: { nom: '', email: '', telephone: '', role: 'operateur' },
  })
  const creation = useMutation({
    mutationFn: creerPersonnel,
    onSuccess: async (cree) => {
      await clientRequetes.invalidateQueries({ queryKey: CLE_UTILISATEURS })
      void clientRequetes.invalidateQueries({ queryKey: requeteComptesUtilisateurs.queryKey })
      surCreation(cree)
    },
  })
  const erreurs = formulaire.formState.errors
  const soumettre = formulaire.handleSubmit((saisie) => creation.mutateAsync(saisie))

  return (
    <form onSubmit={(e) => void soumettre(e).catch(() => {})} noValidate className="space-y-4">
      <Champ libelle="Nom complet" autoComplete="off" erreur={erreurs.nom?.message} {...formulaire.register('nom')} />
      <Champ
        libelle="Adresse e-mail"
        type="email"
        autoComplete="off"
        erreur={erreurs.email?.message}
        {...formulaire.register('email')}
      />
      <Champ
        libelle="Téléphone"
        type="tel"
        inputMode="tel"
        placeholder="07 00 00 00 00"
        erreur={erreurs.telephone?.message}
        {...formulaire.register('telephone')}
      />
      <Choix libelle="Rôle" options={ROLES_EQUIPE} {...formulaire.register('role')} />
      {creation.isError && <Alerte>{messageCreation(creation.error)}</Alerte>}
      <Bouton type="submit" className="w-full" disabled={creation.isPending}>
        {creation.isPending ? 'Création…' : 'Créer le compte'}
      </Bouton>
    </form>
  )
}
