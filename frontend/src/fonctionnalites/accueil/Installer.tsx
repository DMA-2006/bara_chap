/**
 * Installer l'application : une carte sombre, la mascotte, trois atouts en pictogrammes et le
 * bouton d'installation (Chrome, Edge) ou le geste à faire (Safari, autres navigateurs).
 */
import { CheckCircle, DeviceMobile, DownloadSimple, Gift, Lightning } from '@phosphor-icons/react'

import { variantesBouton } from '@/composants/ui/variantes-bouton'
import { cn } from '@/lib/utils'

import { proposerInstallation, useInstallation } from './installation'
import mascotte from './mascotte.webp'

const ATOUTS = [
  { icone: Lightning, libelle: 'Rapide' },
  { icone: Gift, libelle: 'Gratuite' },
  { icone: DeviceMobile, libelle: 'Légère' },
] as const

function Action() {
  const etat = useInstallation()
  if (etat === 'installee') {
    return (
      <p className="inline-flex h-12 items-center gap-2 rounded-full bg-white/10 px-5 text-[15px] font-bold">
        <CheckCircle weight="fill" className="size-5 text-[#34C759]" aria-hidden />
        Déjà installée
      </p>
    )
  }
  if (etat === 'proposable') {
    return (
      <button
        type="button"
        onClick={() => void proposerInstallation()}
        className={cn(variantesBouton({ variante: 'clair', taille: 'grande' }), 'w-full text-encre sm:w-auto sm:px-7')}
      >
        <DownloadSimple weight="bold" className="size-5" aria-hidden />
        Installer
      </button>
    )
  }
  return (
    <p className="text-[14px] leading-snug text-white/75">
      Menu du navigateur → <span className="font-bold text-white">« Ajouter à l’écran d’accueil »</span>
    </p>
  )
}

function Atouts({ className }: { className: string }) {
  return (
    <ul className={cn('flex-wrap gap-1.5', className)}>
      {ATOUTS.map(({ icone: Pictogramme, libelle }) => (
        <li
          key={libelle}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-[13px] font-semibold"
        >
          <Pictogramme weight="fill" className="size-4 text-[#FF8A1F]" aria-hidden />
          {libelle}
        </li>
      ))}
    </ul>
  )
}

export function SectionInstaller() {
  return (
    <section aria-labelledby="installer-titre" className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[28px] bg-encre px-5 py-6 text-white sm:px-10 sm:py-9">
        <span
          aria-hidden
          className="absolute -top-24 -right-20 size-64 rounded-full bg-[radial-gradient(circle,rgb(255_90_60/0.55),transparent_70%)]"
        />
        <div className="relative flex items-center gap-4 sm:gap-8">
          <img
            src={mascotte}
            alt=""
            className="size-20 shrink-0 rounded-[24px] bg-white object-contain p-1.5 shadow-[0_14px_30px_-12px_rgb(0_0_0/0.6)] sm:size-32 sm:rounded-[32px]"
          />
          <div className="min-w-0 flex-1">
            <h2 id="installer-titre" className="text-[22px] leading-tight font-bold tracking-tight sm:text-[30px]">
              L’app dans votre poche
            </h2>
            <Atouts className="mt-3 hidden sm:flex" />
            <div className="mt-4 hidden sm:block">
              <Action />
            </div>
          </div>
        </div>
        <div className="relative mt-5 space-y-4 sm:hidden">
          <Atouts className="flex" />
          <Action />
        </div>
      </div>
    </section>
  )
}
