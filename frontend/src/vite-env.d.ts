/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BASE_URL: string;
  readonly VITE_AUTH_URL: string;
  /** The Google Analytics measurement ID. Empty turns off analytics (#316). */
  readonly VITE_GA_MEASUREMENT_ID?: string;
  /** The URL of MusicBox Interactive. Empty means the production site (#234). */
  readonly VITE_MUSICBOX_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
