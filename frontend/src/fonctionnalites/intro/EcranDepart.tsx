/**
 * L'écran de départ, juste après l'introduction. Volontairement sobre : sur le dégradé de la
 * marque, deux cartes de pros posées de biais l'une sur l'autre (le Gardien BARA'CHAP, un
 * dessin à nous : aucun droit d'image), puis la promesse et le choix. Rien d'autre.
 *
 * Au téléphone, tout tient sur un écran, sans défilement : la scène prend la place qui reste
 * et s'y ajuste (unités de conteneur). Sur ordinateur, deux colonnes : la vitrine à gauche,
 * le texte et les boutons à droite.
 */
import { SealCheck } from '@phosphor-icons/react'
import { Link } from '@tanstack/react-router'
import type { CSSProperties } from 'react'

import logo from '@/assets/logo-barachap.png'
import { Gardien } from '@/composants/gardien/Gardien'
import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

import './depart.css'

const rang = (n: number) => ({ '--rang': n }) as CSSProperties

/** Une carte de pro : le métier, le Gardien, et un seul badge « Vérifié ». */
function CartePro({
  metier,
  chaud,
  className,
  style,
}: {
  metier: string
  chaud?: boolean
  className: string
  style: CSSProperties
}) {
  return (
    <div style={style} className={cn('depart-carte absolute w-[60%] [container-type:inline-size]', className)}>
      <div
        className={cn(
          'depart-flotte rounded-[11cqw] p-[4.5cqw] shadow-[0_28px_50px_-22px_rgb(120_20_10/0.55)]',
          chaud ? 'bg-[#ffe3d3]' : 'bg-white',
        )}
      >
        <div
          className={cn(
            'overflow-hidden rounded-[8cqw] px-[6cqw] pt-[6cqw]',
            chaud ? 'bg-marque text-white' : 'bg-[#fff1ec] text-foreground',
          )}
        >
          <p className="text-[9.5cqw] leading-none font-extrabold tracking-tight">{metier}</p>
          <Gardien humeur="repos" regard={chaud ? -0.6 : 0.6} className="-mb-[4cqw] ml-auto block w-[72%]" />
        </div>
        <p className="mt-[4cqw] flex items-center gap-[2cqw] px-[2cqw] text-[6cqw] font-bold text-succes-fonce">
          <SealCheck weight="fill" className="size-[7cqw]" aria-hidden /> Vérifié
        </p>
      </div>
    </div>
  )
}

export function EcranDepart({ surVoir }: { surVoir: () => void }) {
  return (
    <main aria-label="Bienvenue" className="fixed inset-0 z-50 overflow-hidden bg-background">
      <div className="pt-sur pb-sur mx-auto flex h-full w-full max-w-[480px] flex-col lg:grid lg:max-w-none lg:grid-cols-2 lg:p-0">
        <section className="relative flex min-h-0 flex-1 flex-col lg:h-full">
          <div
            aria-hidden
            className="depart-fond absolute inset-x-0 -top-[env(safe-area-inset-top)] h-[88%] bg-marque [mask-image:linear-gradient(to_bottom,black_60%,transparent)] lg:inset-y-0 lg:top-0 lg:h-full lg:rounded-r-[56px] lg:[mask-image:none]"
          />
          <img
            src={logo}
            alt="BARA’CHAP"
            className="relative mx-auto mt-4 h-10 w-auto shrink-0 rounded-xl bg-white/95 px-3 py-1.5 shadow-sm lg:mt-10 lg:ml-12 lg:h-12"
          />
          {/* La scène prend la place qui reste et s'y ajuste : jamais de défilement. */}
          <div className="relative grid min-h-0 flex-1 place-items-center [container-type:size]">
            <div
              role="img"
              aria-label="Deux réparateurs vérifiés, un plombier et un électricien"
              className="relative aspect-[10/11] w-[min(88cqw,520px,calc(92cqh*10/11))]"
            >
              <CartePro metier="Plombier" className="top-[3%] left-[3%] -rotate-6" style={rang(0)} />
              <CartePro metier="Électricien" chaud className="right-[3%] bottom-[3%] rotate-[5deg]" style={rang(1)} />
            </div>
          </div>
        </section>

        <section className="shrink-0 px-6 pt-2 lg:flex lg:flex-col lg:justify-center lg:px-16 xl:px-24">
          <div className="lg:max-w-md">
            <div className="depart-texte space-y-2.5 lg:space-y-4">
              <h1 className="text-[clamp(26px,min(8.6vw,4.4dvh),34px)] leading-[1.04] font-extrabold tracking-tight text-balance lg:text-[52px]">
                Le bon réparateur, <span className="texte-marque">au bon prix</span>.
              </h1>
              <p className="text-[16px] leading-relaxed text-pretty text-muted-foreground lg:text-[18px]">
                Des pros vérifiés près de chez vous.
              </p>
            </div>

            <div className="depart-actions mt-6 mb-4 space-y-1 lg:mt-10 lg:space-y-3">
              <Link
                to="/inscription"
                className={cn(
                  variantesBouton({ variante: 'marque', taille: 'grande' }),
                  'h-14 w-full rounded-full text-[17px] shadow-[0_16px_30px_-14px_rgb(224_20_30/0.8)]',
                )}
              >
                Créer un compte
              </Link>
              <div className="flex items-center justify-between gap-2">
                <Link
                  to="/connexion"
                  className="inline-flex h-11 items-center px-1 text-[15px] font-bold whitespace-nowrap text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  J’ai déjà un compte
                </Link>
                <button
                  type="button"
                  onClick={surVoir}
                  className="h-11 px-1 text-[15px] font-semibold whitespace-nowrap text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Voir sans compte
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
