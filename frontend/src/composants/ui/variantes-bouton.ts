import { cva } from 'class-variance-authority'

/**
 * Les styles de bouton, aussi pour les liens qui ont l'air de boutons (direction v5) :
 * - `principal` : rouge du logo, légère ombre rouge (l'action n°1 de l'écran) ;
 * - `marque` : dégradé signature, pour l'unique grand appel à l'action d'un écran ;
 * - `contour` : blanc à ombre douce ; `discret` : texte seul ; `doux` : rouge très clair, texte
 *   rouge foncé (action secondaire) ; `sombre` (encre), `clair` (blanc, sur fond coloré),
 *   `verre` (translucide, sur fond coloré), `danger`.
 * Tailles : `normale` (48 px), `petite` (36 px), `grande` (56 px), `icone` (44 px, carré rond).
 */
export const variantesBouton = cva(
  'inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold tracking-[-0.005em] transition-[transform,background-color,box-shadow,color,opacity,filter] duration-150 ease-out active:scale-[0.97] active:duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variante: {
        principal: 'bg-primary text-primary-foreground shadow-[0_6px_16px_-8px_rgb(226_27_35/0.7)] hover:bg-[#cc141c]',
        marque: 'bg-marque text-white shadow-rouge hover:brightness-105',
        contour: 'bg-card text-foreground shadow-carte hover:bg-muted/60',
        discret: 'text-foreground hover:bg-muted',
        doux: 'bg-primary-doux text-primary-fonce hover:bg-[#fbdedc]',
        danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        clair: 'bg-white text-foreground shadow-sm hover:bg-white/90',
        sombre: 'bg-encre text-white hover:bg-encre/90',
        verre: 'bg-white/20 text-white ring-1 ring-white/30 ring-inset hover:bg-white/30',
      },
      taille: {
        normale: 'h-12 px-5 text-[15px]',
        petite: 'h-9 px-3.5 text-[13px]',
        grande: 'h-14 px-6 text-base',
        icone: 'size-11',
      },
    },
    defaultVariants: { variante: 'principal', taille: 'normale' },
  },
)
