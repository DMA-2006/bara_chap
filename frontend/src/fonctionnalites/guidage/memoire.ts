/**
 * Ce que le guidage a déjà montré, gardé dans localStorage (rien de sensible : des drapeaux
 * « déjà vu »). Clés :
 * - `barachap:guidage:desactive` = `'1'` : coupe tout le guidage (écran de bienvenue, astuces).
 *   Les tests de bout en bout le posent (playwright.config.ts) pour ne pas être bloqués ;
 * - `barachap:vu:<sujet>` : un écran de bienvenue (par compte et par mode) ou une astuce, déjà vu.
 *
 * localStorage peut être refusé (navigation privée de certains navigateurs) : on fait alors
 * comme si tout avait été vu, pour ne jamais bloquer personne.
 */
export const CLE_GUIDAGE_DESACTIVE = 'barachap:guidage:desactive'

function lire(cle: string): string | null {
  try {
    return window.localStorage.getItem(cle)
  } catch {
    return '1'
  }
}

function ecrire(cle: string, valeur: string): void {
  try {
    window.localStorage.setItem(cle, valeur)
  } catch {
    // Stockage refusé : tant pis, le guidage réapparaîtra.
  }
}

export function guidageDesactive(): boolean {
  return lire(CLE_GUIDAGE_DESACTIVE) === '1'
}

/** Le sujet a déjà été montré (ou le guidage est coupé). */
export function dejaVu(sujet: string): boolean {
  return guidageDesactive() || lire(`barachap:vu:${sujet}`) !== null
}

export function marquerVu(sujet: string): void {
  ecrire(`barachap:vu:${sujet}`, new Date().toISOString())
}

export function oublierVu(sujet: string): void {
  try {
    window.localStorage.removeItem(`barachap:vu:${sujet}`)
  } catch {
    // Rien à oublier.
  }
}

/** Le sujet de l'écran de bienvenue d'un compte, pour un mode. */
export function sujetBienvenue(compteId: string, mode: string): string {
  return `bienvenue:${compteId}:${mode}`
}
