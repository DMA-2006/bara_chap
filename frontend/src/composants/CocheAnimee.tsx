/**
 * CocheAnimee — la confirmation joyeuse d'une action réussie : un rond vert qui apparaît en
 * ressort, puis une coche qui se dessine (coupé si `prefers-reduced-motion` : la coche est
 * alors affichée directement).
 *
 * Props :
 * - `taille?: number` : en pixels (72 par défaut) ;
 * - `libelle?: string` : ce qu'annoncent les lecteurs d'écran (« Réussi » par défaut) ;
 * - `className`.
 */
import { cn } from '@/lib/utils'

export function CocheAnimee({
  taille = 72,
  libelle = 'Réussi',
  className,
}: {
  taille?: number
  libelle?: string
  className?: string
}) {
  return (
    <svg
      role="img"
      aria-label={libelle}
      width={taille}
      height={taille}
      viewBox="0 0 52 52"
      className={cn('shrink-0 animate-ressort drop-shadow-[0_8px_16px_rgb(31_157_85/0.35)]', className)}
    >
      <circle cx="26" cy="26" r="25" className="fill-succes" />
      <path
        d="M15 27.5 L22.5 34.5 L37.5 19"
        fill="none"
        stroke="white"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{
          strokeDasharray: 34,
          strokeDashoffset: 34,
          animation: 'dessin 0.38s 0.22s cubic-bezier(0.65, 0, 0.35, 1) forwards',
        }}
      />
    </svg>
  )
}
