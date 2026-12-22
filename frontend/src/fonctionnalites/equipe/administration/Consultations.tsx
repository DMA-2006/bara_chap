/**
 * Le journal des consultations : chaque ouverture du dossier, de la pièce d'identité ou d'une
 * preuve d'un réparateur, par qui et quand. La base interdit de le modifier.
 *
 * Présenté comme un fil : rangé par jour (« Aujourd'hui », « Hier »…), l'heure à gauche, et
 * chaque ligne se lit comme une phrase : « Admin Démo a ouvert la pièce d'identité de Yao ».
 */
import {
  CaretRight,
  Eye,
  FileText,
  IdentificationCard,
  Image as IconeImage,
  LockKey,
  type Icon,
} from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { type Consultation, type ObjetConsulte, requeteConsultations } from '@/api/administration'
import { messageErreur } from '@/api/erreurs'
import { TEINTES, type Teinte } from '@/composants/teintes'
import { Alerte } from '@/composants/ui/alerte'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement, EtatVide } from '@/composants/ui/etat'

import { grouperParJour, heure } from './jours'
import { PagesServeur } from './PagesServeur'

const VISUELS: Readonly<Record<ObjetConsulte, { icone: Icon; teinte: Teinte; verbe: string; legende: string }>> = {
  dossier: { icone: FileText, teinte: 'bleu', verbe: 'le dossier d’inscription', legende: 'Dossier' },
  piece_identite: {
    icone: IdentificationCard,
    teinte: 'violet',
    verbe: 'la pièce d’identité',
    legende: 'Pièce d’identité',
  },
  preuve: { icone: IconeImage, teinte: 'menthe', verbe: 'une preuve de savoir-faire', legende: 'Preuve' },
}

export function Consultations() {
  const [page, setPage] = useState(1)
  const { data, isPending, isError, error, isPlaceholderData } = useQuery(requeteConsultations(page))
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <EnTetePage
        titre="Consultations de données"
        sousTitre="Qui a ouvert les données sensibles d’un réparateur, et quand."
        retour={{ to: '/equipe/administration', libelle: 'Administration' }}
      />

      <div className="flex flex-col gap-3 rounded-3xl bg-card p-4 shadow-carte sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2.5 text-[13px] text-muted-foreground">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-succes/12 text-succes-fonce">
            <LockKey className="size-4" weight="fill" aria-hidden />
          </span>
          Journal inaltérable : personne ne peut modifier ni effacer une ligne.
        </p>
        <ul className="flex flex-wrap gap-1.5" aria-label="Légende">
          {Object.values(VISUELS).map(({ icone: Icone, teinte, legende }) => (
            <li
              key={legende}
              className="inline-flex items-center gap-1.5 rounded-full bg-muted/70 py-1 pr-2.5 pl-1 text-[12px] font-semibold"
            >
              <span
                className="grid size-5 place-items-center rounded-full text-white"
                style={{ background: TEINTES[teinte].teinte }}
              >
                <Icone className="size-3" weight="fill" aria-hidden />
              </span>
              {legende}
            </li>
          ))}
        </ul>
      </div>

      {isPending ? (
        <Chargement lignes={4} />
      ) : isError ? (
        <Alerte>{messageErreur(error)}</Alerte>
      ) : data.elements.length === 0 ? (
        <EtatVide icone={Eye} titre="Aucune consultation" texte="Personne n’a encore ouvert de dossier." />
      ) : (
        <>
          <div className="space-y-6">
            {grouperParJour(data.elements, (c) => c.cree_le).map((groupe) => (
              <section key={groupe.cle} aria-labelledby={`jour-${groupe.cle}`} className="space-y-2">
                <h2
                  id={`jour-${groupe.cle}`}
                  className="flex items-center gap-2 px-1 text-[13px] font-bold tracking-wide text-muted-foreground uppercase"
                >
                  {groupe.titre}
                  <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">
                    {groupe.elements.length}
                  </span>
                </h2>
                <ol className="overflow-hidden rounded-3xl bg-card shadow-carte">
                  {groupe.elements.map((c) => (
                    <LigneConsultation key={c.id} consultation={c} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
          <PagesServeur
            page={page}
            suite={data.suite}
            nombre={data.elements.length}
            toujours
            chargement={isPlaceholderData}
            surPage={setPage}
          />
        </>
      )}
    </div>
  )
}

function LigneConsultation({ consultation: c }: { consultation: Consultation }) {
  const { icone: Icone, teinte, verbe } = VISUELS[c.objet]
  return (
    <li className="border-t border-border/60 first:border-t-0">
      <Link
        to="/equipe/reparateurs/$reparateurId"
        params={{ reparateurId: c.reparateur_id }}
        className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/60 focus-visible:outline-none"
      >
        <time
          dateTime={c.cree_le}
          className="w-11 shrink-0 text-[13px] font-semibold text-muted-foreground tabular-nums"
        >
          {heure(c.cree_le)}
        </time>
        <span
          className="grid size-9 shrink-0 place-items-center rounded-xl text-white"
          style={{ background: TEINTES[teinte].teinte }}
        >
          <Icone className="size-[18px]" weight="fill" aria-hidden />
        </span>
        <p className="min-w-0 flex-1 text-[14px] leading-snug text-muted-foreground">
          <strong className="font-semibold text-foreground">{c.auteur_nom}</strong> a ouvert {verbe} de{' '}
          <strong className="font-semibold text-foreground">{c.reparateur_nom}</strong>
        </p>
        <CaretRight className="size-4 shrink-0 text-muted-foreground" weight="bold" aria-hidden />
      </Link>
    </li>
  )
}
