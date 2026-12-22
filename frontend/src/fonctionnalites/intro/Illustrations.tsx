/**
 * Les illustrations animées de l'introduction : de vraies photos du métier et des éléments qui
 * vivent (étiquettes qui sautillent, ondes, devis qui se remplit, chemin qui se dessine).
 * Décoratives : le texte de l'écran dit tout.
 */
import { Microphone, SealCheck, Star } from '@phosphor-icons/react'
import type { CSSProperties } from 'react'

import climatisation from '@/assets/photos/climatisation.webp'
import plomberie from '@/assets/photos/plomberie.webp'
import reparateur from '@/assets/photos/reparateur.webp'
import { LogoOperateur } from '@/composants/Operateurs'

import type { IllustrationIntro } from './contenu'

const rang = (n: number) => ({ '--rang': n }) as CSSProperties

function Panne() {
  return (
    <div className="intro-scene">
      <img
        src={plomberie}
        alt=""
        className="absolute inset-[8%] size-[84%] rotate-[-3deg] rounded-[36px] object-cover shadow-[0_30px_60px_-24px_rgb(120_40_20/0.45)]"
      />
      {['Fuite d’eau', 'Clim en panne', 'Prise grillée'].map((texte, i) => (
        <span
          key={texte}
          style={rang(i)}
          className={[
            'intro-pop absolute rounded-full bg-white px-3.5 py-2 text-[13px] font-bold shadow-[0_10px_24px_-10px_rgb(0_0_0/0.35)]',
            ['-left-1 top-[14%]', '-right-2 top-[42%]', 'left-[6%] bottom-[18%]'][i],
          ].join(' ')}
        >
          {texte}
        </span>
      ))}
      <span className="absolute right-[6%] bottom-[4%] grid size-16 place-items-center">
        <span style={rang(0)} className="intro-onde absolute inset-0 rounded-full bg-primary/40" />
        <span style={rang(1)} className="intro-onde absolute inset-0 rounded-full bg-primary/40" />
        <span className="relative grid size-14 place-items-center rounded-full bg-marque text-white shadow-rouge">
          <Microphone className="size-7" weight="fill" />
        </span>
      </span>
    </div>
  )
}

function Pros() {
  const voisins = [
    { initiales: 'AK', couleur: '#0A84FF' },
    { initiales: 'MD', couleur: '#2CA94B' },
    { initiales: 'SB', couleur: '#E8590C' },
    { initiales: 'YT', couleur: '#AF52DE' },
  ]
  return (
    <div className="intro-scene grid place-items-center">
      {[0, 1, 2].map((i) => (
        <span key={i} style={rang(i)} className="intro-onde absolute inset-[6%] rounded-full border-2 border-info/50" />
      ))}
      <div className="intro-orbite absolute inset-[2%]">
        {voisins.map((v, i) => (
          <span
            key={v.initiales}
            className={[
              'absolute grid size-11 place-items-center rounded-full text-[13px] font-extrabold text-white ring-4 ring-white',
              [
                'left-1/2 -top-1 -translate-x-1/2',
                '-right-1 top-1/2 -translate-y-1/2',
                'left-1/2 -bottom-1 -translate-x-1/2',
                '-left-1 top-1/2 -translate-y-1/2',
              ][i],
            ].join(' ')}
            style={{ background: v.couleur }}
          >
            {v.initiales}
          </span>
        ))}
      </div>
      <div className="intro-pop relative w-[46%] rounded-[26px] bg-white p-2.5 shadow-[0_24px_50px_-20px_rgb(20_40_90/0.45)]">
        <img src={reparateur} alt="" className="aspect-square w-full rounded-[20px] object-cover" />
        <p className="mt-2 flex items-center gap-1 text-[14px] font-extrabold">
          Yao K. <SealCheck className="size-4 text-info" weight="fill" />
        </p>
        <p className="flex items-center gap-1 text-[12px] font-semibold text-muted-foreground">
          <Star className="size-3.5 text-[#f5a524]" weight="fill" /> 4,9 · Plombier
        </p>
      </div>
    </div>
  )
}

function Paiement() {
  return (
    <div className="intro-scene grid place-items-center">
      <img
        src={climatisation}
        alt=""
        className="absolute inset-[4%] size-[92%] rounded-[40px] object-cover opacity-25 blur-[1px]"
      />
      <div className="intro-pop relative w-[74%] space-y-3 rounded-[26px] bg-white p-5 shadow-[0_28px_60px_-22px_rgb(20_80_40/0.45)]">
        <p className="text-[12px] font-bold tracking-wide text-muted-foreground uppercase">Devis</p>
        {[
          ['Main-d’œuvre', '25 000 F'],
          ['Pièces', '20 000 F'],
        ].map(([libelle, prix], i) => (
          <div key={libelle} className="flex items-center justify-between gap-3 text-[14px]">
            <span>{libelle}</span>
            <span style={rang(i)} className="intro-ligne font-bold tabular-nums">
              {prix}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-dashed pt-3 text-[17px] font-extrabold">
          <span>Total</span>
          <span className="tabular-nums">45 000 F</span>
        </div>
        <span className="intro-tampon absolute -top-4 -right-5 rounded-xl border-[3px] border-succes bg-white px-3 py-1 text-[15px] font-black tracking-wide text-succes uppercase">
          Payé ✓
        </span>
      </div>
      <div className="absolute bottom-[3%] flex gap-2">
        {(['wave', 'orange_money', 'mtn_money', 'moov_money'] as const).map((moyen, i) => (
          <span key={moyen} style={rang(i + 3)} className="intro-pop">
            <LogoOperateur moyen={moyen} className="size-11 shadow-md" />
          </span>
        ))}
      </div>
    </div>
  )
}

function Suivi() {
  const bouge = !(
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
  const chemin = 'M 52 250 C 90 250 92 182 140 176 S 196 120 214 92 S 248 64 262 58'
  return (
    <div className="intro-scene overflow-hidden rounded-[40px] bg-[#efe9e1] shadow-[0_30px_60px_-26px_rgb(60_40_120/0.45)]">
      <svg viewBox="0 0 320 320" className="absolute inset-0 size-full" aria-hidden>
        {/* Le quartier : des îlots et des rues. */}
        <g fill="#e2dbd1">
          <rect x="18" y="20" width="96" height="70" rx="10" />
          <rect x="130" y="18" width="70" height="56" rx="10" />
          <rect x="226" y="110" width="80" height="80" rx="10" />
          <rect x="20" y="110" width="80" height="96" rx="10" />
          <rect x="150" y="210" width="150" height="90" rx="10" />
        </g>
        <path d="M0 100 H320 M120 0 V320 M0 220 H140 M210 0 V200" stroke="#fff" strokeWidth="12" fill="none" />
        <rect x="236" y="20" width="66" height="70" rx="12" fill="#cfe8c9" />
        {/* L'itinéraire : bordure blanche, trait plein. */}
        <path d={chemin} stroke="#fff" strokeWidth="13" strokeLinecap="round" fill="none" />
        <path
          d={chemin}
          pathLength={1}
          className="intro-chemin"
          stroke="#E21B23"
          strokeWidth="7"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="52" cy="250" r="9" fill="#fff" stroke="#E21B23" strokeWidth="4" />
        {/* L'arrivée : une épingle rouge. */}
        <g transform="translate(262 58)">
          <path
            d="M0 0 C-14 -16 -16 -22 -16 -30 A16 16 0 1 1 16 -30 C16 -22 14 -16 0 0 Z"
            fill="#E21B23"
            stroke="#fff"
            strokeWidth="3"
          />
          <circle cy="-30" r="6" fill="#fff" />
        </g>
        {/* Le réparateur qui suit le chemin (immobile au départ si le mouvement est réduit). */}
        <g transform={bouge ? undefined : 'translate(52 250)'}>
          <circle r="17" fill="#0A84FF" stroke="#fff" strokeWidth="5" />
          <circle r="5" fill="#fff" />
          {bouge && (
            <animateMotion
              dur="5s"
              begin="1.2s"
              repeatCount="indefinite"
              path={chemin}
              keyPoints="0;1;1"
              keyTimes="0;0.8;1"
              calcMode="linear"
            />
          )}
        </g>
      </svg>
      <div style={rang(4)} className="intro-pop absolute top-4 left-4 rounded-2xl bg-white px-4 py-2.5 shadow-lg">
        <p className="text-[12px] font-semibold text-muted-foreground">Yao arrive dans</p>
        <p className="text-[20px] leading-tight font-extrabold">6 min · 2,1 km</p>
      </div>
    </div>
  )
}

export function IllustrationIntro({ nom }: { nom: IllustrationIntro }) {
  switch (nom) {
    case 'panne':
      return <Panne />
    case 'pros':
      return <Pros />
    case 'paiement':
      return <Paiement />
    case 'suivi':
      return <Suivi />
  }
}
