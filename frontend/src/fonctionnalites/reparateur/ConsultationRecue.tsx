/**
 * BARA'CHAP demande un prix au réparateur pour une panne.
 *
 * Le réparateur donne SON prix (main-d'œuvre, matériaux, délai) ; le prix du client est fixé
 * ensuite par BARA'CHAP. Il peut le corriger tant que la consultation est ouverte, ou renoncer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { METIERS, URGENCES } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  CLE_REPARATEUR,
  declinerOffre,
  type OffreRecue,
  proposerPrix,
  requeteOffreRecue,
  STATUTS_OFFRE_RECUE,
} from '@/api/reparateur'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Champ } from '@/composants/ui/champ'
import { FilMessages } from '@/fonctionnalites/demandes/FilMessages'
import { VignettePiece } from '@/fonctionnalites/demandes/VignettePiece'
import { formaterDateHeure, formaterFcfa } from '@/lib/formats'
import { useEnvois } from '@/lib/reseau'
import { COMMUNES } from '@/lib/validation'

const MONTANT_MAX = 100_000_000

/** Un montant saisi « 15 000 » ou « 15000 » ; undefined s'il n'est pas un entier valable. */
function lireMontant(saisie: string, minimum: number): number | undefined {
  const nombre = Number(saisie.replace(/\s/g, ''))
  return saisie.trim() !== '' && Number.isInteger(nombre) && nombre >= minimum && nombre <= MONTANT_MAX
    ? nombre
    : undefined
}

const DELAIS: readonly { heures: number; libelle: string }[] = [
  { heures: 4, libelle: 'Dans la journée' },
  { heures: 24, libelle: 'Sous 24 h' },
  { heures: 48, libelle: 'Sous 48 h' },
  { heures: 72, libelle: 'Sous 3 jours' },
  { heures: 168, libelle: 'Sous une semaine' },
]

function FormulairePrix({ offre }: { offre: OffreRecue }) {
  const clientRequetes = useQueryClient()
  const [mainOeuvre, setMainOeuvre] = useState(offre.prix_main_oeuvre?.toString() ?? '')
  const [materiaux, setMateriaux] = useState(offre.prix_materiaux?.toString() ?? '0')
  const [delai, setDelai] = useState(offre.delai_heures ?? 24)
  const relire = () => clientRequetes.invalidateQueries({ queryKey: CLE_REPARATEUR })

  const prixMainOeuvre = lireMontant(mainOeuvre, 1)
  const prixMateriaux = lireMontant(materiaux, 0)
  const envoi = useMutation({
    mutationFn: () =>
      proposerPrix(offre.id, {
        prix_main_oeuvre: prixMainOeuvre!,
        prix_materiaux: prixMateriaux!,
        delai_heures: delai,
      }),
    onSuccess: relire,
  })
  const renoncement = useMutation({ mutationFn: () => declinerOffre(offre.id), onSuccess: relire })
  const dejaPropose = offre.statut === 'proposee'

  return (
    <section className="space-y-4 rounded-lg border bg-background p-4">
      <h2 className="font-semibold">{dejaPropose ? 'Votre prix (vous pouvez le corriger)' : 'Votre prix'}</h2>
      <Champ
        libelle="Main-d’œuvre (F CFA)"
        inputMode="numeric"
        value={mainOeuvre}
        onChange={(e) => setMainOeuvre(e.target.value)}
        erreur={mainOeuvre && prixMainOeuvre === undefined ? 'Un montant entier en F CFA' : undefined}
      />
      <Champ
        libelle="Matériaux à acheter (F CFA)"
        inputMode="numeric"
        aide="0 si vous n’achetez rien."
        value={materiaux}
        onChange={(e) => setMateriaux(e.target.value)}
        erreur={prixMateriaux === undefined ? 'Un montant entier en F CFA' : undefined}
      />
      <fieldset className="space-y-1.5">
        <legend className="text-sm font-medium">Vous pouvez intervenir</legend>
        <div className="flex flex-wrap gap-2 pt-1">
          {DELAIS.map((choix) => (
            <label
              key={choix.heures}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/10"
            >
              <input
                type="radio"
                name="delai"
                className="accent-primary"
                checked={delai === choix.heures}
                onChange={() => setDelai(choix.heures)}
              />
              {choix.libelle}
            </label>
          ))}
        </div>
      </fieldset>
      {prixMainOeuvre !== undefined && prixMateriaux !== undefined && (
        <p className="text-sm">
          Total : <strong>{formaterFcfa(prixMainOeuvre + prixMateriaux)}</strong>
        </p>
      )}
      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      {envoi.isSuccess && !envoi.isPending && (
        <Alerte ton="info">Prix envoyé. BARA’CHAP prépare le devis du client et vous tient au courant.</Alerte>
      )}
      <div className="flex flex-wrap gap-2">
        <Bouton
          onClick={() => envoi.mutate()}
          disabled={prixMainOeuvre === undefined || prixMateriaux === undefined || envoi.isPending}
        >
          {envoi.isPending ? 'Envoi…' : dejaPropose ? 'Corriger mon prix' : 'Envoyer mon prix'}
        </Bouton>
        <Bouton variante="discret" onClick={() => renoncement.mutate()} disabled={renoncement.isPending}>
          Je ne peux pas
        </Bouton>
      </div>
      {renoncement.isError && <Alerte>{messageErreur(renoncement.error)}</Alerte>}
    </section>
  )
}

export function ConsultationRecue({ offreId }: { offreId: string }) {
  const { data: offre, isPending, error } = useQuery(requeteOffreRecue(offreId))
  const messages = useEnvois().filter((e) => e.nature === 'message' && e.demande_id === offre?.demande_id)

  const retour = (
    <Link
      to="/reparateur"
      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> Accueil
    </Link>
  )
  if (isPending) return <p className="text-sm text-muted-foreground">Chargement…</p>
  if (!offre) {
    return (
      <div className="space-y-4">
        {retour}
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  }

  const photos = offre.pieces.filter((p) => p.type === 'photo')
  const vocaux = offre.pieces.filter((p) => p.type === 'vocal')
  return (
    <article className="space-y-6">
      <header className="space-y-2">
        {retour}
        <h1 className="text-xl font-semibold">
          {METIERS[offre.categorie]} à {COMMUNES[offre.commune]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {offre.reference} · {URGENCES[offre.urgence].libelle} · {STATUTS_OFFRE_RECUE[offre.statut]} · demandé le{' '}
          {formaterDateHeure(offre.sollicitee_le)}
        </p>
      </header>

      {offre.description && (
        <section className="space-y-2">
          <h2 className="font-semibold">Le travail</h2>
          <p className="whitespace-pre-wrap text-sm">{offre.description}</p>
        </section>
      )}
      {offre.pieces.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Photos et notes du client</h2>
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((piece) => (
                <li key={piece.id}>
                  <VignettePiece piece={piece} />
                </li>
              ))}
            </ul>
          )}
          {vocaux.map((piece) => (
            <VignettePiece key={piece.id} piece={piece} />
          ))}
        </section>
      )}

      {offre.peut_repondre ? (
        <FormulairePrix key={offre.repondu_le ?? 'nouveau'} offre={offre} />
      ) : (
        offre.prix_main_oeuvre !== null && (
          <p className="text-sm">
            Votre prix : {formaterFcfa(offre.prix_main_oeuvre + (offre.prix_materiaux ?? 0))} (main-d’œuvre{' '}
            {formaterFcfa(offre.prix_main_oeuvre)}, matériaux {formaterFcfa(offre.prix_materiaux ?? 0)})
          </p>
        )
      )}

      {offre.description !== null && (
        <FilMessages
          demandeId={offre.demande_id}
          envois={messages}
          titre="Questions à BARA’CHAP"
          invitation="Une question sur ce travail ? Écrivez à BARA’CHAP. Le client ne voit pas ces messages."
        />
      )}
    </article>
  )
}
