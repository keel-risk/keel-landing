/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KEEL_API_BASE?: string
  readonly VITE_KEEL_API_MOCK?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
