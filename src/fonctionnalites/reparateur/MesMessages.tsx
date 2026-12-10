import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import { requeteFils } from '@/api/reparateur'
import { Alerte } from '@/composants/ui/alerte'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES } from '@/lib/validation'

const classesRetour = 'inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground'

/** Les fils ouverts par BARA'CHAP avec ce réparateur, un par demande. */
export function MesMessages() {
  const { data: fils, isPending, error } = useQuery(requeteFils)
  return (
    <section className="space-y-4">
      <Link to="/reparateur" className={classesRetour}>
        <ArrowLeft className="size-4" aria-hidden /> Accueil
      </Link>
      <h1 className="text-xl font-semibold">Messages</h1>
      {isPending && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {!fils && error && <Alerte>{messageErreur(error)}</Alerte>}
      {fils?.length === 0 && <p className="text-sm text-muted-foreground">Aucun message de BARA’CHAP.</p>}
      {fils && fils.length > 0 && (
        <ul className="divide-y rounded-lg border bg-background">
          {fils.map((fil) => (
            <li key={fil.demande_id}>
              <Link
                to="/reparateur/messages/$demandeId"
                params={{ demandeId: fil.demande_id }}
                className="block p-4 text-sm hover:bg-muted/50"
              >
                <span className="font-medium">
                  {METIERS[fil.categorie]} · {COMMUNES[fil.commune]}
                </span>
                <span className="block text-muted-foreground">{fil.reference}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function FilReparateur({ demandeId }: { demandeId: string }) {
  const envois = useEnvois().filter((e) => e.nature === 'message' && e.demande_id === demandeId)
  return (
    <section className="space-y-4">
      <Link to="/reparateur/messages" className={classesRetour}>
        <ArrowLeft className="size-4" aria-hidden /> Messages
      </Link>
      <FilMessages demandeId={demandeId} envois={envois} titre="Messages avec BARA’CHAP" />
    </section>
  )
}
