/**
 * La vraie carte sous le radar (Leaflet, chargée à la demande) : elle vole d'une vue à l'autre de
 * façon que le cercle du radar, fixe à l'écran, couvre exactement `rayon_km` autour de `centre`.
 * Les pros sont dessinés à leur place réelle et suivent la carte pendant le zoom.
 */
import L from 'leaflet'
import { useEffect, useMemo, useRef } from 'react'

import type { PrestataireResume } from '@/api/annuaire'
import type { Metier } from '@/api/demandes'
import '@/composants/carte/carte.css'
import { ATTRIBUTION, URL_TUILES } from '@/composants/carte/types'
import { styleMetier } from '@/composants/icones-metiers'
import type { PointGeo } from '@/lib/geo/distance'

import { metierAffiche } from '../presentation'
import { ecarter, PART_CERCLE, placerSurRadar, zoomPourRayon } from './placement'

export type ProprietesFond = {
  centre: PointGeo
  rayon_km: number
  pros: readonly PrestataireResume[]
  metier?: Metier | undefined
  /** Durée du vol vers une nouvelle vue, en secondes ; 0 : sans mouvement. */
  vol_s: number
}

const versLatLng = (p: PointGeo): L.LatLngTuple => [p.latitude, p.longitude]

const diametre = (carte: L.Map) => {
  const { x, y } = carte.getSize()
  return Math.min(x, y) * PART_CERCLE
}

export default function FondRadar({ centre, rayon_km, pros, metier, vol_s }: ProprietesFond) {
  const noeud = useRef<HTMLDivElement>(null)
  const carte = useRef<L.Map | null>(null)
  const epingles = useRef(new Map<string, HTMLElement>())
  const visibles = useMemo(() => pros.filter((p) => p.position_approx), [pros])
  // Deux pros au même endroit, ou un pro sous « Vous » : un petit décalage, en parts du cercle.
  const ecarts = useMemo(() => {
    const reelles = visibles.map((p) => placerSurRadar(centre, p.position_approx!, rayon_km, { min: 0, max: 1 }))
    const degagees = reelles.map((place, i) =>
      place.r < 0.26 ? placerSurRadar(centre, visibles[i]!.position_approx!, rayon_km, { min: 0.26, max: 1 }) : place,
    )
    return ecarter(degagees, 0.25).map((p, i) => ({ x: p.x - reelles[i]!.x, y: p.y - reelles[i]!.y }))
  }, [visibles, centre, rayon_km])

  const vue = useRef({ centre, rayon_km, visibles, ecarts })
  const placer = useRef(() => {
    const instance = carte.current
    if (!instance) return
    const rayonPx = diametre(instance) / 2
    vue.current.visibles.forEach((p, i) => {
      const element = epingles.current.get(p.id)
      if (!element) return
      const { x, y } = instance.latLngToContainerPoint(versLatLng(p.position_approx!))
      const ecart = vue.current.ecarts[i]!
      element.style.transform = `translate(${x + ecart.x * rayonPx}px, ${y + ecart.y * rayonPx}px)`
    })
  })

  useEffect(() => {
    vue.current = { centre, rayon_km, visibles, ecarts }
    placer.current()
  })

  useEffect(() => {
    const element = noeud.current
    if (!element) return
    const instance = L.map(element, {
      zoomControl: false,
      dragging: false,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      scrollWheelZoom: false,
      // Zoom au plus juste : le cercle doit couvrir exactement le rayon annoncé.
      zoomSnap: 0,
    })
    instance.attributionControl.setPrefix(false)
    // Dessous, un fond grossier (peu d'images, vite chargées) : pas de trou gris quand on recule.
    L.tileLayer(URL_TUILES, {
      maxNativeZoom: 10,
      maxZoom: 15,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)
    L.tileLayer(URL_TUILES, {
      attribution: ATTRIBUTION,
      maxZoom: 19,
      keepBuffer: 4,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(instance)
    const recadrer = () => {
      const { centre: c, rayon_km: km } = vue.current
      instance.setView(versLatLng(c), zoomPourRayon(km, c.latitude, diametre(instance)), { animate: false })
    }
    recadrer()
    carte.current = instance
    const suivre = () => placer.current()
    instance.on('move zoom resize', suivre)
    suivre()
    let taille = `${element.clientWidth}x${element.clientHeight}`
    const observateur = new ResizeObserver(() => {
      const nouvelle = `${element.clientWidth}x${element.clientHeight}`
      if (nouvelle === taille) return
      taille = nouvelle
      instance.invalidateSize({ pan: false })
      recadrer()
    })
    observateur.observe(element)
    return () => {
      observateur.disconnect()
      carte.current = null
      instance.remove()
    }
  }, [])

  const { latitude, longitude } = centre
  useEffect(() => {
    const instance = carte.current
    if (!instance) return
    const zoom = zoomPourRayon(rayon_km, latitude, diametre(instance))
    const { x, y } = instance.getSize()
    // Un vol demande un cadre déjà mesuré (le <dialog> naît sans taille) et une vue différente.
    const vole = vol_s > 0 && x > 0 && y > 0 && Math.abs(instance.getZoom() - zoom) > 0.01
    if (vole) instance.flyTo([latitude, longitude], zoom, { duration: vol_s })
    else instance.setView([latitude, longitude], zoom, { animate: false })
  }, [latitude, longitude, rayon_km, vol_s])

  return (
    <>
      <div ref={noeud} className="carte-v5 radar-fond absolute inset-0 isolate z-0" />
      <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden" aria-hidden>
        {visibles.map((p, i) => {
          const { teinte, icone: Pictogramme } = styleMetier(metierAffiche(p.metiers, metier))
          const delai = `${300 + (i % 6) * 180}ms`
          return (
            <span
              key={p.id}
              ref={(element) => {
                if (element) epingles.current.set(p.id, element)
                else epingles.current.delete(p.id)
              }}
              className="absolute top-0 left-0 size-0"
            >
              <span
                className="radar-echo absolute -inset-5 rounded-full"
                style={{ backgroundColor: teinte, animationDelay: delai }}
              />
              <span
                className="radar-trouve absolute -inset-5 flex items-center justify-center rounded-full text-white shadow-[0_8px_18px_-4px_rgb(40_10_5/0.6)] ring-[3px] ring-white"
                style={{ backgroundColor: teinte, animationDelay: delai }}
              >
                <Pictogramme className="size-5" weight="fill" />
              </span>
            </span>
          )
        })}
      </div>
    </>
  )
}
