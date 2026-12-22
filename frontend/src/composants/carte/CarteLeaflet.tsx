/**
 * L'implémentation Leaflet de `CarteIntegree` (chargée à la demande : Leaflet et sa feuille de
 * style ne pèsent pas sur le premier chargement de l'application). Voir `CarteIntegree.tsx`.
 *
 * Les marqueurs sont dessinés par React (`ContenuMarqueur`) dans les icônes Leaflet, par des
 * portails : couleurs, icônes Phosphor et animations restent ceux de l'application.
 */
import L from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { PointGeo } from '@/lib/geo/distance'
import { cn } from '@/lib/utils'

import './carte.css'
import { ContenuMarqueur } from './ContenuMarqueur'
import { ATTRIBUTION, CENTRE_PAR_DEFAUT, GABARITS, type MarqueurCarte, type ProprietesCarte, URL_TUILES } from './types'

type Couche = { genre: MarqueurCarte['genre']; marqueur?: L.Marker; cercle?: L.Circle }

const versLatLng = (p: PointGeo): L.LatLngTuple => [p.latitude, p.longitude]
const ROUGE = '#E21B23'
const BLEU = '#0A84FF'

function mouvementReduit(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function creerCouche(
  carte: L.Map,
  m: MarqueurCarte,
  element: HTMLElement,
  rappels: { current: ProprietesCarte },
): Couche {
  if (m.genre === 'zone') {
    const couleur = m.couleur ?? ROUGE
    const cercle = L.circle(versLatLng(m.point), {
      radius: m.rayon_m ?? 150,
      color: couleur,
      weight: 2,
      opacity: 0.55,
      fillColor: couleur,
      fillOpacity: 0.16,
      interactive: false,
    }).addTo(carte)
    return { genre: m.genre, cercle }
  }

  const gabarit = GABARITS[m.genre]
  const cliquable = m.genre === 'pastille'
  const marqueur = L.marker(versLatLng(m.point), {
    icon: L.divIcon({
      html: element,
      className: 'marqueur-v5',
      iconSize: [...gabarit.taille],
      iconAnchor: [...gabarit.ancre],
    }),
    draggable: Boolean(m.deplacable),
    interactive: cliquable || Boolean(m.deplacable),
    keyboard: cliquable,
    zIndexOffset: m.genre === 'vous' ? 500 : m.genre === 'epingle' ? 800 : 0,
    riseOnHover: cliquable,
  }).addTo(carte)
  const icone = marqueur.getElement()
  if (icone && cliquable) {
    icone.setAttribute('role', 'button')
    icone.setAttribute('aria-label', m.libelle)
  }
  marqueur.on('click', () => rappels.current.surClicMarqueur?.(m.id))
  marqueur.on('dragend', () => {
    const { lat, lng } = marqueur.getLatLng()
    rappels.current.surDeplacement?.(m.id, { latitude: lat, longitude: lng })
  })

  let cercle: L.Circle | undefined
  if (m.genre === 'vous' && m.rayon_m && m.rayon_m > 25) {
    cercle = L.circle(versLatLng(m.point), {
      radius: m.rayon_m,
      color: BLEU,
      weight: 1,
      opacity: 0.35,
      fillColor: BLEU,
      fillOpacity: 0.1,
      interactive: false,
    }).addTo(carte)
  }
  return { genre: m.genre, marqueur, ...(cercle ? { cercle } : {}) }
}

/** L'élément DOM d'un marqueur, créé à la première demande : React y dessine, Leaflet le pose. */
function elementPour(reserve: Map<string, HTMLElement>, id: string): HTMLElement {
  let element = reserve.get(id)
  if (!element) {
    element = document.createElement('div')
    reserve.set(id, element)
  }
  return element
}

function retirer(carte: L.Map, couche: Couche) {
  if (couche.marqueur) carte.removeLayer(couche.marqueur)
  if (couche.cercle) carte.removeLayer(couche.cercle)
}

export default function CarteLeaflet(proprietes: ProprietesCarte) {
  const { marqueurs, centre, ligne, hauteur = 240, libelle = 'Carte', className } = proprietes
  const conteneur = useRef<HTMLDivElement>(null)
  // Les dernières props, lues par les gestionnaires Leaflet et les effets à clé.
  const rappels = useRef(proprietes)
  const couches = useRef(new Map<string, Couche>())
  // Réserve des éléments de marqueur : une Map stable (jamais remplacée), lue au rendu.
  const [reserve] = useState(() => new Map<string, HTMLElement>())
  const [carte, setCarte] = useState<L.Map | null>(null)
  const cadrer = useRef<(() => void) | null>(null)

  useEffect(() => {
    rappels.current = proprietes
  })

  // Création, une seule fois : les gestes permis sont fixés à la naissance de la carte.
  useEffect(() => {
    const noeud = conteneur.current
    if (!noeud) return
    const { interactions = true, centre: depart, zoom = 14 } = rappels.current
    const reduit = mouvementReduit()
    const instance = L.map(noeud, {
      zoomControl: interactions,
      dragging: interactions,
      touchZoom: interactions,
      doubleClickZoom: interactions,
      boxZoom: false,
      keyboard: interactions,
      // La molette fait défiler la page, pas la carte (carte posée dans une page).
      scrollWheelZoom: false,
      zoomAnimation: !reduit,
      fadeAnimation: !reduit,
      markerZoomAnimation: !reduit,
      attributionControl: true,
    })
    instance.attributionControl.setPrefix(false)
    L.tileLayer(URL_TUILES, {
      attribution: ATTRIBUTION,
      maxZoom: 19,
      // OpenStreetMap exige l'origine du site ; la page, elle, n'envoie aucun référent.
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)
    instance.setView(versLatLng(depart ?? CENTRE_PAR_DEFAUT), zoom)
    instance.on('click', (e: L.LeafletMouseEvent) =>
      rappels.current.surClicCarte?.({ latitude: e.latlng.lat, longitude: e.latlng.lng }),
    )
    // Une carte née dans un bloc encore sans taille (chargement, feuille qui s'ouvre) se
    // recadre dès qu'elle en a une.
    const observateur = new ResizeObserver(() => {
      instance.invalidateSize({ pan: false })
      cadrer.current?.()
    })
    observateur.observe(noeud)
    const memoire = couches.current
    setCarte(instance)
    return () => {
      observateur.disconnect()
      memoire.clear()
      instance.remove()
    }
  }, [])

  // Marqueurs : création, déplacement, retrait.
  useEffect(() => {
    if (!carte) return
    const memoire = couches.current
    const vus = new Set<string>()
    for (const m of marqueurs) {
      vus.add(m.id)
      let couche = memoire.get(m.id)
      if (couche && couche.genre !== m.genre) {
        retirer(carte, couche)
        couche = undefined
      }
      if (!couche) {
        memoire.set(m.id, creerCouche(carte, m, elementPour(reserve, m.id), rappels))
        continue
      }
      couche.marqueur?.setLatLng(versLatLng(m.point))
      couche.marqueur?.setZIndexOffset(m.actif ? 1000 : m.genre === 'vous' ? 500 : m.genre === 'epingle' ? 800 : 0)
      couche.cercle?.setLatLng(versLatLng(m.point))
      if (m.rayon_m && couche.cercle) couche.cercle.setRadius(m.rayon_m)
      if (couche.marqueur?.dragging) {
        if (m.deplacable) couche.marqueur.dragging.enable()
        else couche.marqueur.dragging.disable()
      }
    }
    for (const [id, couche] of memoire) {
      if (vus.has(id)) continue
      retirer(carte, couche)
      memoire.delete(id)
      reserve.delete(id)
    }
  }, [carte, marqueurs, reserve])

  // Le chemin, comme sur un GPS : un trait plein avec une bordure blanche, qui suit la route
  // quand on la connaît (`cleLigne` résume `ligne`).
  const cleLigne = ligne ? ligne.map((p) => `${p.latitude},${p.longitude}`).join(';') : ''
  useEffect(() => {
    const points = rappels.current.ligne
    if (!carte || !cleLigne || !points || points.length < 2) return
    const trace = points.map(versLatLng)
    const commun = { lineCap: 'round', lineJoin: 'round', interactive: false } as const
    const bordure = L.polyline(trace, { ...commun, color: '#ffffff', weight: 11, opacity: 1 }).addTo(carte)
    const trait = L.polyline(trace, { ...commun, color: ROUGE, weight: 6, opacity: 1 }).addTo(carte)
    return () => {
      carte.removeLayer(trait)
      carte.removeLayer(bordure)
    }
  }, [carte, cleLigne])

  // La distance écrite au milieu du trait. Leaflet pose l'élément ; le texte passe par
  // `textContent` (jamais de HTML), et la CSS le centre sur le point (pas de style en ligne).
  const etiquette = proprietes.etiquetteLigne ?? ''
  useEffect(() => {
    const points = rappels.current.ligne
    if (!carte || !cleLigne || !points || !etiquette) return
    // Le point du milieu du chemin (pas le milieu du segment : la route tourne).
    const milieu = points[Math.floor((points.length - 1) / 2)]
    const suivant = points[Math.ceil((points.length - 1) / 2)]
    if (!milieu || !suivant) return
    const element = document.createElement('span')
    element.className = 'etiquette-ligne'
    element.textContent = etiquette
    const repere = L.marker([(milieu.latitude + suivant.latitude) / 2, (milieu.longitude + suivant.longitude) / 2], {
      icon: L.divIcon({ html: element, className: 'etiquette-ligne-ancre', iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 900,
    }).addTo(carte)
    return () => {
      carte.removeLayer(repere)
    }
  }, [carte, cleLigne, etiquette])

  // Cadrage : sur tous les marqueurs (`ajuster`), ou sur le centre demandé. Les clés résument
  // les points : un simple nouveau rendu ne recadre pas la carte sous les doigts.
  const clePoints = marqueurs
    .map((m) => `${m.id}:${m.point.latitude.toFixed(5)},${m.point.longitude.toFixed(5)}`)
    .join('|')
  const cleCentre = centre ? `${centre.latitude},${centre.longitude}` : ''
  const ajuster = Boolean(proprietes.ajuster)
  useEffect(() => {
    if (!carte) return
    const recadrer = (anime: boolean) => {
      const { marqueurs: liste, ligne: trait, centre: vise, zoom = 14 } = rappels.current
      if (ajuster && liste.length > 0) {
        const limites = L.latLngBounds([])
        for (const m of liste) {
          const couche = couches.current.get(m.id)
          if (couche?.cercle && m.genre === 'zone') limites.extend(couche.cercle.getBounds())
          else limites.extend(versLatLng(m.point))
        }
        if (trait) for (const p of trait) limites.extend(versLatLng(p))
        const unSeul = limites.getNorthEast().equals(limites.getSouthWest())
        if (unSeul) carte.setView(limites.getCenter(), zoom, { animate: anime })
        else carte.fitBounds(limites, { padding: [48, 48], maxZoom: 16, animate: anime })
        return
      }
      if (vise) carte.setView(versLatLng(vise), Math.max(carte.getZoom(), zoom), { animate: anime })
    }
    cadrer.current = () => recadrer(false)
    recadrer(!mouvementReduit())
  }, [carte, ajuster, clePoints, cleCentre, cleLigne])

  return (
    <div
      role="region"
      aria-label={libelle}
      className={cn('relative isolate z-0 overflow-hidden rounded-2xl bg-[#ece6df]', className)}
      style={className?.match(/\bh-/) ? undefined : { height: hauteur }}
    >
      <div ref={conteneur} className="carte-v5 absolute inset-0" />
      {carte &&
        marqueurs.map((m) =>
          m.genre === 'zone' ? null : createPortal(<ContenuMarqueur marqueur={m} />, elementPour(reserve, m.id), m.id),
        )}
    </div>
  )
}
