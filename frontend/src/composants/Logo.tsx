/**
 * L'identité BARA'CHAP, tirée du logo officiel (src/assets) : la mascotte au casque,
 * le lettrage « Bara'Chap » et le logo complet. Les icônes de l'application installée
 * (PWA) viennent de public/icone-app.png, à la construction.
 */
import logoComplet from '@/assets/logo-barachap.png'
import mascotte from '@/assets/logo-mascotte.png'
import lettrage from '@/assets/logo-texte.png'
import { cn } from '@/lib/utils'

/** La mascotte seule, pour les petites places. */
export function MarqueLogo({ className }: { className?: string }) {
  return <img src={mascotte} alt="" className={cn('size-10 shrink-0 object-contain', className)} />
}

/** La mascotte et le lettrage, pour les en-têtes. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <MarqueLogo />
      <img src={lettrage} alt="BARA’CHAP, réparation et services" className="h-9 w-auto min-w-0 object-contain" />
    </span>
  )
}

/** Le logo complet : mascotte et lettrage. */
export function LogoComplet({ className }: { className?: string }) {
  return <img src={logoComplet} alt="BARA’CHAP, réparation et services" className={cn('object-contain', className)} />
}
