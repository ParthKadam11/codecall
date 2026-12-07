/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Server origin when web is on another host (Vercel). No trailing slash. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
