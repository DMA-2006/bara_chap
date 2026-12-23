/**
 * usePosition — la position du téléphone, partagée par tous les écrans et gardée pour la session
 * (sessionStorage) : on ne la redemande pas à chaque page.
 *
 *   const { etat, point, demander, definir, oublier } = usePosition()
 *   const { etat } = usePosition({ auto: true })   // relit le GPS seul si l'accès est DÉJÀ accordé
 *
 * `etat` :
 * - `{ statut: 'idle' }` : rien demandé ;
 * - `{ statut: 'demande' }` : le navigateur cherche (et affiche peut-être sa question d'autorisation) ;
 * - `{ statut: 'ok', lat, lng, precision_m, source, horodatage }` : `source` = `'gps'`, `'carte'`
 *   (épingle déplacée) ou `'commune'` (centre d'une commune choisie à la main) ; `precision_m` est
 *   null sauf pour le GPS ;
 * - `{ statut: 'refusee' }` : l'utilisateur a refusé (le réglage du navigateur le bloque) ;
 * - `{ statut: 'indisponible' }` : pas de GPS, délai de 15 s dépassé, ou page hors https.
 *
 * `point` : `{ latitude, longitude }` si `ok`, sinon null (pratique pour l'API et `distance.ts`).
 * `demander()` : lit le GPS (haute précision, 15 s). Si une position est déjà connue, elle reste
 *   affichée pendant la nouvelle lecture. Renvoie l'état final.
 * `definir({ latitude, longitude }, source, commune?)` : position choisie à la main (repli).
 * `oublier()` : revient à `idle` et efface la mémoire de session.
 *
 * `usePosition({ suivre: true })` : tant que l'écran est ouvert et que le GPS a déjà répondu,
 *   la position suit le téléphone en direct (`watchPosition`, partagé entre les écrans).
 *
 * `lireGps()` est exporté pour un usage ponctuel hors React (formulaire de lieu, par exemple).
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'

import type { Commune } from '@/api/types'

import type { PointGeo } from './distance'

export type SourcePosition = 'gps' | 'carte' | 'commune'

export type PositionConnue = {
  statut: 'ok'
  lat: number
  lng: number
  /** Rayon d'incertitude du GPS, en mètres ; null pour une position choisie à la main. */
  precision_m: number | null
  source: SourcePosition
  /** La commune choisie (source `commune`) ; sinon inconnue ici (voir `useCommuneProche`). */
  commune?: Commune
  /** Date de la lecture, en millisecondes. */
  horodatage: number
}

export type EtatPosition =
  { statut: 'idle' } | { statut: 'demande' } | PositionConnue | { statut: 'refusee' } | { statut: 'indisponible' }

export type ErreurGps = 'refusee' | 'indisponible'

const CLE = 'barachap:position'
export const DELAI_GPS_MS = 15_000

/** Lit le GPS une fois (haute précision, 15 s). Rejette avec `'refusee'` ou `'indisponible'`. */
export function lireGps(): Promise<{ lat: number; lng: number; precision_m: number }> {
  return new Promise((resoudre, rejeter: (raison: ErreurGps) => void) => {
    // Hors https (serveur de développement ouvert par l'adresse du réseau local), le navigateur
    // refuse la position sans rien demander.
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || window.isSecureContext === false) {
      rejeter('indisponible')
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resoudre({
          // Six décimales : environ 10 cm, bien assez pour trouver une porte.
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
          precision_m: Math.round(coords.accuracy),
        }),
      (erreur) => rejeter(erreur.code === erreur.PERMISSION_DENIED ? 'refusee' : 'indisponible'),
      { enableHighAccuracy: true, timeout: DELAI_GPS_MS, maximumAge: 30_000 },
    )
  })
}

// ---- Mémoire partagée (un seul état pour toute l'application) ----

function relire(): EtatPosition {
  try {
    const brut = sessionStorage.getItem(CLE)
    if (!brut) return { statut: 'idle' }
    const p = JSON.parse(brut) as PositionConnue
    if (p.statut === 'ok' && Number.isFinite(p.lat) && Number.isFinite(p.lng)) return p
  } catch {
    // Mémoire illisible : on repart de zéro.
  }
  return { statut: 'idle' }
}

let etatCourant: EtatPosition | null = null
const abonnes = new Set<() => void>()

function lireEtat(): EtatPosition {
  etatCourant ??= relire()
  return etatCourant
}

function ecrire(suivant: EtatPosition) {
  etatCourant = suivant
  try {
    if (suivant.statut === 'ok') sessionStorage.setItem(CLE, JSON.stringify(suivant))
    else if (suivant.statut === 'idle') sessionStorage.removeItem(CLE)
  } catch {
    // Navigation privée stricte : la position reste en mémoire le temps de la page.
  }
  for (const abonne of abonnes) abonne()
}

function sAbonner(abonne: () => void) {
  abonnes.add(abonne)
  return () => abonnes.delete(abonne)
}

let lectureEnCours: Promise<EtatPosition> | null = null

/** Lit le GPS et met à jour l'état partagé (une seule lecture à la fois). */
export function demanderPosition(): Promise<EtatPosition> {
  if (lectureEnCours) return lectureEnCours
  const avant = lireEtat()
  if (avant.statut !== 'ok') ecrire({ statut: 'demande' })
  lectureEnCours = lireGps()
    .then(({ lat, lng, precision_m }) => {
      const suivant: PositionConnue = { statut: 'ok', lat, lng, precision_m, source: 'gps', horodatage: Date.now() }
      ecrire(suivant)
      return suivant as EtatPosition
    })
    .catch((raison: ErreurGps) => {
      // Une position déjà connue reste valable si la relecture échoue.
      const suivant: EtatPosition = avant.statut === 'ok' ? avant : { statut: raison }
      ecrire(suivant)
      return suivant
    })
    .finally(() => {
      lectureEnCours = null
    })
  return lectureEnCours
}

// ---- Suivi en direct : un seul `watchPosition` pour tous les écrans qui le demandent ----

let suiveurs = 0
let idSuivi: number | null = null

function gpsDisponible(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator && window.isSecureContext !== false
}

/** Suit le téléphone jusqu'à l'appel de la fonction rendue ; le GPS s'éteint au dernier arrêt. */
export function suivrePosition(): () => void {
  if (!gpsDisponible()) return () => {}
  suiveurs += 1
  idSuivi ??= navigator.geolocation.watchPosition(
    ({ coords }) =>
      ecrire({
        statut: 'ok',
        lat: Number(coords.latitude.toFixed(6)),
        lng: Number(coords.longitude.toFixed(6)),
        precision_m: Math.round(coords.accuracy),
        source: 'gps',
        horodatage: Date.now(),
      }),
    // Une lecture ratée (tunnel, immeuble) garde la dernière position connue.
    () => {},
    { enableHighAccuracy: true, maximumAge: 5_000, timeout: 30_000 },
  )
  let arrete = false
  return () => {
    if (arrete) return
    arrete = true
    suiveurs -= 1
    if (suiveurs === 0 && idSuivi !== null) {
      navigator.geolocation.clearWatch(idSuivi)
      idSuivi = null
    }
  }
}

/** Pose une position choisie à la main (épingle sur la carte, centre d'une commune). */
export function definirPosition(point: PointGeo, source: Exclude<SourcePosition, 'gps'>, commune?: Commune) {
  ecrire({
    statut: 'ok',
    lat: point.latitude,
    lng: point.longitude,
    precision_m: null,
    source,
    ...(commune ? { commune } : {}),
    horodatage: Date.now(),
  })
}

export function oublierPosition() {
  ecrire({ statut: 'idle' })
}

/** Le point `{ latitude, longitude }` d'un état, ou null. */
export function pointDe(etat: EtatPosition): PointGeo | null {
  return etat.statut === 'ok' ? { latitude: etat.lat, longitude: etat.lng } : null
}

/** Remet la mémoire à zéro (tests). */
export function reinitialiserPosition() {
  etatCourant = null
  lectureEnCours = null
  suiveurs = 0
  idSuivi = null
}

async function accesDejaAccorde(): Promise<boolean> {
  try {
    const permission = await navigator.permissions?.query({ name: 'geolocation' })
    return permission?.state === 'granted'
  } catch {
    return false
  }
}

export function usePosition({ auto = false, suivre = false }: { auto?: boolean; suivre?: boolean } = {}) {
  const etat = useSyncExternalStore(sAbonner, lireEtat, lireEtat)
  // Le suivi ne démarre qu'après une première lecture GPS réussie : l'autorisation est acquise,
  // aucune question ne surgit sans geste de l'utilisateur.
  const gpsAcquis = etat.statut === 'ok' && etat.source === 'gps'
  useEffect(() => (suivre && gpsAcquis ? suivrePosition() : undefined), [suivre, gpsAcquis])

  useEffect(() => {
    if (!auto || lireEtat().statut !== 'idle') return
    let actif = true
    // Jamais de question d'autorisation sans geste de l'utilisateur : seulement si c'est déjà permis.
    void accesDejaAccorde().then((accorde) => {
      if (actif && accorde && lireEtat().statut === 'idle') void demanderPosition()
    })
    return () => {
      actif = false
    }
  }, [auto])

  const demander = useCallback(() => demanderPosition(), [])
  const point = useMemo(() => pointDe(etat), [etat])
  return { etat, point, demander, definir: definirPosition, oublier: oublierPosition }
}
