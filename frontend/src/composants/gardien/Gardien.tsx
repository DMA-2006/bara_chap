/**
 * Le Gardien — notre réparateur au casque rouge BARA'CHAP, dessiné pour l'application (aucune
 * image d'autrui). Il vit sur les pages d'accès :
 * - `repos` : il sourit et cligne des yeux de temps en temps ;
 * - `regarde` : ses yeux suivent la saisie (`regard`, de -1 à gauche à 1 à droite) ;
 * - `cache` : il se cache les yeux des deux mains pendant le mot de passe ;
 * - `coucou` : mot de passe affiché, il écarte deux doigts et jette un œil ;
 * - `content` : grand sourire, yeux plissés (compte créé, connexion réussie) ;
 * - `triste` : sourcils tombants (une erreur).
 * Décoratif (`aria-hidden`) : la bulle de texte voisine dit la même chose aux lecteurs d'écran.
 */
import type { CSSProperties } from 'react'

import { cn } from '@/lib/utils'

import './gardien.css'

export type HumeurGardien = 'repos' | 'regarde' | 'cache' | 'coucou' | 'content' | 'triste'

const PEAU = '#B9733F'
const PEAU_OMBRE = '#9A5A2E'
const ENCRE = '#2B1D16'
const ROUGE = '#E21B23'
const ROUGE_FONCE = '#B3121A'

export function Gardien({
  humeur = 'repos',
  regard = 0,
  className,
}: {
  humeur?: HumeurGardien
  regard?: number
  className?: string
}) {
  const decalage = Math.max(-1, Math.min(1, regard)) * 5
  const yeuxFermes = humeur === 'cache' || humeur === 'content'
  const mains = humeur === 'cache' ? 'devant' : humeur === 'coucou' ? 'coucou' : 'bas'
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden
      className={cn('gardien overflow-visible', className)}
      data-humeur={humeur}
      style={{ '--regard': `${decalage}px` } as CSSProperties}
    >
      {/* Épaules et col de la tenue. */}
      <path d="M38 200 C42 166 64 150 100 150 C136 150 158 166 162 200 Z" fill={ROUGE} />
      <path d="M82 152 L100 172 L118 152 Z" fill="#fff" />
      <path d="M100 172 L100 200" stroke={ROUGE_FONCE} strokeWidth="3" />

      {/* La tête qui respire doucement. */}
      <g className="gardien-tete">
        <rect x="88" y="128" width="24" height="26" rx="10" fill={PEAU_OMBRE} />
        <ellipse cx="54" cy="100" rx="10" ry="13" fill={PEAU} />
        <ellipse cx="146" cy="100" rx="10" ry="13" fill={PEAU} />
        <ellipse cx="100" cy="98" rx="46" ry="50" fill={PEAU} />

        {/* Le casque, avec son « B ». */}
        <path d="M50 78 C50 38 74 22 100 22 C126 22 150 38 150 78 Z" fill={ROUGE} />
        <path d="M40 80 C40 72 160 72 160 80 C160 88 40 88 40 80 Z" fill={ROUGE_FONCE} />
        <path
          d="M70 34 C80 27 90 25 100 25"
          stroke="#fff"
          strokeOpacity="0.45"
          strokeWidth="5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="100" cy="52" r="13" fill="#fff" />
        <text
          x="100"
          y="58.5"
          textAnchor="middle"
          fontSize="18"
          fontWeight="900"
          fill={ROUGE}
          fontFamily="system-ui, sans-serif"
        >
          B
        </text>

        {/* Sourcils. */}
        <g className="gardien-sourcils" stroke={ENCRE} strokeWidth="4" strokeLinecap="round" fill="none">
          <path className="gardien-sourcil-g" d="M68 90 Q78 85 88 89" />
          <path className="gardien-sourcil-d" d="M112 89 Q122 85 132 90" />
        </g>

        {/* Les yeux ouverts : le blanc, et les pupilles qui suivent la saisie. */}
        <g className={cn('gardien-yeux', yeuxFermes && 'gardien-yeux-fermes')}>
          <ellipse cx="78" cy="104" rx="10" ry="11" fill="#fff" />
          <ellipse cx="122" cy="104" rx="10" ry="11" fill="#fff" />
          <g className="gardien-pupilles">
            <circle cx="78" cy="106" r="5.5" fill={ENCRE} />
            <circle cx="122" cy="106" r="5.5" fill={ENCRE} />
            <circle cx="80" cy="104" r="1.8" fill="#fff" />
            <circle cx="124" cy="104" r="1.8" fill="#fff" />
          </g>
        </g>
        {/* Les yeux fermés (ou plissés de joie). */}
        <g
          className={cn('gardien-paupieres', yeuxFermes && 'gardien-paupieres-visibles')}
          stroke={ENCRE}
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        >
          {humeur === 'content' ? (
            <>
              <path d="M68 107 Q78 97 88 107" />
              <path d="M112 107 Q122 97 132 107" />
            </>
          ) : (
            <>
              <path d="M68 104 Q78 111 88 104" />
              <path d="M112 104 Q122 111 132 104" />
            </>
          )}
        </g>

        {/* Joues et nez. */}
        <ellipse cx="68" cy="122" rx="8" ry="5" fill={ROUGE} opacity="0.18" />
        <ellipse cx="132" cy="122" rx="8" ry="5" fill={ROUGE} opacity="0.18" />
        <path
          d="M100 108 Q95 120 100 122 Q104 123 106 120"
          stroke={PEAU_OMBRE}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />

        {/* La bouche, selon l'humeur. */}
        {humeur === 'content' || humeur === 'coucou' ? (
          <path d="M80 128 Q100 152 120 128 Q100 136 80 128 Z" fill={ENCRE} />
        ) : humeur === 'triste' ? (
          <path d="M86 138 Q100 128 114 138" stroke={ENCRE} strokeWidth="4" strokeLinecap="round" fill="none" />
        ) : humeur === 'cache' ? (
          <ellipse cx="100" cy="134" rx="6" ry="5" fill={ENCRE} />
        ) : (
          <path d="M84 130 Q100 144 116 130" stroke={ENCRE} strokeWidth="4" strokeLinecap="round" fill="none" />
        )}
      </g>

      {/* Les mains gantées : en bas, devant les yeux, ou deux doigts écartés. */}
      <g className="gardien-main gardien-main-g" data-position={mains}>
        <rect x="56" y="88" width="40" height="36" rx="16" fill={PEAU} />
        <path d="M66 92 V118 M76 90 V120 M86 92 V118" stroke={PEAU_OMBRE} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="58" y="120" width="36" height="16" rx="7" fill={ROUGE} />
      </g>
      <g className="gardien-main gardien-main-d" data-position={mains}>
        <rect x="104" y="88" width="40" height="36" rx="16" fill={PEAU} />
        <path d="M114 92 V118 M124 90 V120 M134 92 V118" stroke={PEAU_OMBRE} strokeWidth="2.5" strokeLinecap="round" />
        <rect x="106" y="120" width="36" height="16" rx="7" fill={ROUGE} />
      </g>
    </svg>
  )
}
