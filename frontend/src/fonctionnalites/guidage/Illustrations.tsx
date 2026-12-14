/**
 * Les dessins des cartes de bienvenue : la mascotte, des tuiles colorées qui flottent, de mini
 * cartes « app ». Purement décoratifs (`aria-hidden`) : le titre et la phrase de la carte disent
 * tout. Chaque dessin tient dans un carré d'environ 260 px.
 */
import { Coins, CurrencyCircleDollar, MapPin, PersonSimpleWalk, Receipt, Wallet } from '@phosphor-icons/react'
import type { CSSProperties, ReactNode } from 'react'

import mascotte from '@/assets/logo-mascotte.png'
import { CocheAnimee } from '@/composants/CocheAnimee'
import { TuileIcone } from '@/composants/TuileIcone'
import { TuileMetier } from '@/composants/TuileMetier'
import { Pastille } from '@/composants/ui/pastille'
import { cn } from '@/lib/utils'

import type { CarteBienvenue } from './contenu'

/** Un élément posé à une place précise, qui flotte doucement avec un décalage. */
function Flottant({
  children,
  className,
  retard = 0,
  style,
}: {
  children: ReactNode
  className?: string
  retard?: number
  style?: CSSProperties
}) {
  return (
    <div className={cn('absolute', className)} style={style}>
      <div className="animate-flotte" style={{ animationDelay: `${retard}ms` }}>
        <div className="animate-ressort" style={{ animationDelay: `${150 + retard / 4}ms` }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function Mascotte({ className }: { className?: string }) {
  return (
    <div className={cn('relative flex items-center justify-center', className)}>
      <span className="absolute inset-3 rounded-full bg-white shadow-flottant" />
      <img src={mascotte} alt="" className="relative size-[78%] animate-flotte object-contain" />
    </div>
  )
}

/** Une mini carte façon notification iOS. */
function MiniCarte({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center gap-3 rounded-2xl bg-white px-3.5 py-3 shadow-flottant', className)}>
      {children}
    </div>
  )
}

function Services() {
  return (
    <>
      <Mascotte className="size-40" />
      <Flottant className="top-[6%] left-[8%]" retard={0}>
        <TuileMetier metier="plomberie" taille="lg" className="-rotate-6" />
      </Flottant>
      <Flottant className="top-[2%] right-[10%]" retard={500}>
        <TuileMetier metier="electricite" taille="md" className="rotate-6" />
      </Flottant>
      <Flottant className="right-[4%] bottom-[16%]" retard={900}>
        <TuileMetier metier="climatisation" taille="lg" className="rotate-3" />
      </Flottant>
      <Flottant className="bottom-[6%] left-[12%]" retard={1300}>
        <TuileMetier metier="peinture" taille="md" className="-rotate-3" />
      </Flottant>
      <Flottant className="top-[44%] left-[0%]" retard={1700}>
        <TuileMetier metier="menuiserie" taille="sm" />
      </Flottant>
    </>
  )
}

function Radar() {
  return (
    <>
      <div className="absolute inset-[4%] rounded-full border-2 border-primary/10" />
      <div className="absolute inset-[18%] rounded-full border-2 border-primary/15" />
      <div className="absolute inset-[32%] rounded-full border-2 border-primary/20" />
      <div
        className="absolute inset-[4%] animate-[spin_3.6s_linear_infinite] rounded-full"
        style={{ background: 'conic-gradient(from 0deg, rgb(226 27 35 / 0.22), transparent 28%)' }}
      />
      <TuileIcone icone={MapPin} teinte="marque" taille="lg" className="relative rounded-full shadow-rouge" />
      <Flottant className="top-[10%] left-[22%]" retard={200}>
        <TuileMetier metier="plomberie" taille="sm" className="rounded-full ring-2 ring-white" />
      </Flottant>
      <Flottant className="top-[30%] right-[8%]" retard={700}>
        <TuileMetier metier="electricite" taille="sm" className="rounded-full ring-2 ring-white" />
      </Flottant>
      <Flottant className="bottom-[14%] left-[14%]" retard={1100}>
        <TuileMetier metier="maconnerie" taille="sm" className="rounded-full ring-2 ring-white" />
      </Flottant>
      <Flottant className="right-[22%] bottom-[4%]" retard={1500}>
        <Pastille ton="succes" taille="md" className="bg-white shadow-flottant">
          1,2 km
        </Pastille>
      </Flottant>
    </>
  )
}

function Suivi() {
  return (
    <>
      <Flottant className="-top-1 -right-1 z-10" retard={400}>
        <Mascotte className="size-20" />
      </Flottant>
      <div className="echelon flex w-[86%] flex-col gap-2.5">
        <MiniCarte>
          <TuileIcone icone={Receipt} teinte="bleu" />
          <span className="flex-1 text-sm font-bold">Prix reçu</span>
          <span className="text-sm font-extrabold tabular-nums">25 000 F</span>
        </MiniCarte>
        <MiniCarte className="translate-x-3">
          <TuileIcone icone={PersonSimpleWalk} teinte="orange" />
          <span className="flex-1 text-sm font-bold">Le pro arrive</span>
          <Pastille ton="attention">10 h</Pastille>
        </MiniCarte>
        <MiniCarte>
          <CocheAnimee taille={32} libelle="" />
          <span className="flex-1 text-sm font-bold">Travaux finis</span>
          <Pastille ton="succes">Garanti</Pastille>
        </MiniCarte>
      </div>
    </>
  )
}

function Demandes() {
  return (
    <>
      <Flottant className="-top-1 -left-1 z-10" retard={400}>
        <Mascotte className="size-20" />
      </Flottant>
      <div className="echelon flex w-[86%] flex-col gap-2.5">
        <MiniCarte>
          <TuileMetier metier="plomberie" taille="sm" />
          <span className="flex-1 text-sm font-bold">Fuite sous l’évier</span>
          <Pastille ton="succes">0,8 km</Pastille>
        </MiniCarte>
        <MiniCarte className="translate-x-3">
          <TuileMetier metier="electricite" taille="sm" />
          <span className="flex-1 text-sm font-bold">Prise grillée</span>
          <Pastille ton="succes">1,5 km</Pastille>
        </MiniCarte>
        <MiniCarte>
          <TuileMetier metier="climatisation" taille="sm" />
          <span className="flex-1 text-sm font-bold">Clim en panne</span>
          <Pastille ton="info">2,1 km</Pastille>
        </MiniCarte>
      </div>
    </>
  )
}

function Prix() {
  return (
    <>
      <Mascotte className="absolute -top-1 -left-1 size-24" />
      <div className="w-[78%] animate-ressort rounded-[26px] bg-white p-5 shadow-flottant">
        <div className="flex items-center gap-2.5">
          <TuileIcone icone={Coins} teinte="jaune" />
          <span className="text-sm font-bold text-muted-foreground">Votre prix</span>
        </div>
        <p className="mt-3 text-[34px] leading-none font-extrabold tracking-tight tabular-nums">25 000 F</p>
        <div className="mt-4 flex gap-2">
          <Pastille ton="info">Main-d’œuvre</Pastille>
          <Pastille ton="neutre">2 jours</Pastille>
        </div>
      </div>
    </>
  )
}

function Paiement() {
  return (
    <>
      <div className="w-[78%] animate-ressort rounded-[26px] bg-marque p-5 text-white shadow-rouge">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-[9px] bg-white/25">
            <Wallet className="size-5" weight="fill" />
          </span>
          <span className="text-sm font-bold">Mobile Money</span>
        </div>
        <p className="mt-3 text-[34px] leading-none font-extrabold tracking-tight tabular-nums">+ 25 000 F</p>
        <p className="mt-2 text-sm font-semibold text-white/90">Paiement reçu</p>
      </div>
      <Flottant className="top-[8%] right-[8%]" retard={300}>
        <CocheAnimee taille={56} libelle="" />
      </Flottant>
      <Flottant className="bottom-[6%] left-[8%]" retard={900}>
        <TuileIcone icone={CurrencyCircleDollar} teinte="vert" taille="md" className="-rotate-6" />
      </Flottant>
    </>
  )
}

const DESSINS: Readonly<Record<CarteBienvenue['illustration'], () => ReactNode>> = {
  services: Services,
  radar: Radar,
  suivi: Suivi,
  demandes: Demandes,
  prix: Prix,
  paiement: Paiement,
}

export function IllustrationBienvenue({ nom, className }: { nom: CarteBienvenue['illustration']; className?: string }) {
  const Dessin = DESSINS[nom]
  return (
    <div aria-hidden className={cn('relative flex aspect-square w-full items-center justify-center', className)}>
      <Dessin />
    </div>
  )
}
