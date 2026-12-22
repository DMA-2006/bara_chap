interface ImportMetaEnv {
  /** Adresse du back si elle diffère de celle du front. Vide : même origine. */
  readonly VITE_API_URL?: string
  /** Numéro de l'assistance (Appeler / WhatsApp dans la feuille « Aide »). Vide : pas de numéro. */
  readonly VITE_CONTACT_TELEPHONE?: string
  /** Gabarit des tuiles des cartes intégrées ({z}/{x}/{y}). Vide : OpenStreetMap. */
  readonly VITE_TUILES_URL?: string
  /** Identifiant client OAuth Google (…apps.googleusercontent.com). Vide : pas de bouton Google. */
  readonly VITE_GOOGLE_CLIENT_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Version de package.json, injectée par Vite. */
declare const __VERSION_APPLICATION__: string
