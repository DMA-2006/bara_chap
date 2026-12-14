/**
 * BARA'CHAP demande un prix au réparateur pour une panne.
 *
 * Le réparateur donne SON prix (main-d'œuvre, matériaux, délai) ; le prix du client est fixé
 * ensuite par BARA'CHAP. Il peut le corriger tant que la consultation est ouverte, ou renoncer.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Microphone } from '@phosphor-icons/react'
import { useState } from 'react'

import { METIERS } from '@/api/demandes'
import { messageErreur } from '@/api/erreurs'
import {
  CLE_REPARATEUR,
  declinerOffre,
  type OffreRecue,
  proposerPrix,
  requeteOffreRecue,
  STATUTS_OFFRE_RECUE,
} from '@/api/reparateur'
import { PastilleUrgence } from '@/composants/PastilleUrgence'
import { Alerte } from '@/composants/ui/alerte'
import { Bouton } from '@/composants/ui/bouton'
import { Carte, Rubrique } from '@/composants/ui/carte'
import { Champ } from '@/composants/ui/champ'
import { EnTetePage } from '@/composants/ui/en-tete-page'
import { Chargement } from '@/composants/ui/etat'
import { TuileMetier } from '@/composants/TuileMetier'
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
    <Carte className="space-y-5 ring-2 ring-primary/15">
      <h2 className="text-xl font-bold">{dejaPropose ? 'Votre prix (vous pouvez le corriger)' : 'Votre prix'}</h2>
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
              className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border bg-card px-4 text-sm font-semibold transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary-doux has-[:checked]:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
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
        <p className="flex items-baseline justify-between gap-3 rounded-2xl bg-encre px-5 py-4 text-white">
          <span className="text-sm text-white/70">Total : </span>
          <strong className="text-2xl font-extrabold tabular-nums">
            {formaterFcfa(prixMainOeuvre + prixMateriaux)}
          </strong>
        </p>
      )}
      {envoi.isError && <Alerte>{messageErreur(envoi.error)}</Alerte>}
      {envoi.isSuccess && !envoi.isPending && (
        <Alerte ton="info">Prix envoyé. BARA’CHAP prépare le devis du client et vous tient au courant.</Alerte>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Bouton
          taille="grande"
          className="w-full sm:w-auto"
          onClick={() => envoi.mutate()}
          disabled={prixMainOeuvre === undefined || prixMateriaux === undefined || envoi.isPending}
        >
          {envoi.isPending ? 'Envoi…' : dejaPropose ? 'Corriger mon prix' : 'Envoyer mon prix'}
        </Bouton>
        <Bouton
          variante="discret"
          className="w-full sm:w-auto"
          onClick={() => renoncement.mutate()}
          disabled={renoncement.isPending}
        >
          Je ne peux pas
        </Bouton>
      </div>
      {renoncement.isError && <Alerte>{messageErreur(renoncement.error)}</Alerte>}
    </Carte>
  )
}

export function ConsultationRecue({ offreId }: { offreId: string }) {
  const { data: offre, isPending, error } = useQuery(requeteOffreRecue(offreId))
  const messages = useEnvois().filter((e) => e.nature === 'message' && e.demande_id === offre?.demande_id)

  const retour = { to: '/reparateur', libelle: 'Accueil' } as const
  if (isPending) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Demande de prix" retour={retour} />
        <Chargement lignes={3} />
      </div>
    )
  }
  if (!offre) {
    return (
      <div className="space-y-6">
        <EnTetePage titre="Demande de prix" retour={retour} />
        <Alerte>{messageErreur(error)}</Alerte>
      </div>
    )
  }

  const photos = offre.pieces.filter((p) => p.type === 'photo')
  const vocaux = offre.pieces.filter((p) => p.type === 'vocal')
  return (
    <article className="space-y-6">
      <EnTetePage
        retour={retour}
        etiquette={
          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex items-center rounded-full bg-attention/18 px-2.5 py-1 text-xs font-semibold text-attention-fonce">
              {STATUTS_OFFRE_RECUE[offre.statut]}
            </span>
            <PastilleUrgence urgence={offre.urgence} toujours />
          </div>
        }
        titre={`${METIERS[offre.categorie]} à ${COMMUNES[offre.commune]}`}
        sousTitre={
          <>
            {offre.reference} · demandé le {formaterDateHeure(offre.sollicitee_le)}
          </>
        }
      />

      {offre.description && (
        <Carte className="flex items-start gap-3.5">
          <TuileMetier metier={offre.categorie} />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-[17px] font-bold">Le travail</h2>
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{offre.description}</p>
          </div>
        </Carte>
      )}
      {offre.pieces.length > 0 && (
        <Rubrique titre="Photos et notes du client">
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 [&_.aspect-square]:rounded-2xl [&_.aspect-square]:border-0">
              {photos.map((piece) => (
                <li key={piece.id}>
                  <VignettePiece piece={piece} />
                </li>
              ))}
            </ul>
          )}
          {vocaux.map((piece) => (
            <div key={piece.id} className="flex items-center gap-3 rounded-3xl bg-card p-3 shadow-carte">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-doux text-primary">
                <Microphone className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <VignettePiece piece={piece} />
              </div>
            </div>
          ))}
        </Rubrique>
      )}

      {offre.peut_repondre ? (
        <FormulairePrix key={offre.repondu_le ?? 'nouveau'} offre={offre} />
      ) : (
        offre.prix_main_oeuvre !== null && (
          <Carte className="bg-encre text-white">
            <p className="text-sm text-white/70">Votre prix : </p>
            <p className="text-2xl font-extrabold tabular-nums">
              {formaterFcfa(offre.prix_main_oeuvre + (offre.prix_materiaux ?? 0))}
            </p>
            <p className="mt-1 text-sm text-white/70">
              (main-d’œuvre {formaterFcfa(offre.prix_main_oeuvre)}, matériaux {formaterFcfa(offre.prix_materiaux ?? 0)})
            </p>
          </Carte>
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
