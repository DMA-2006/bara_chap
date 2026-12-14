interface ImportMetaEnv {
  /** Adresse du back si elle diffère de celle du front. Vide : même origine. */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Version de package.json, injectée par Vite. */
declare const __VERSION_APPLICATION__: string
