interface ImportMetaEnv {
  /** Set to "true" to load RxDB's dev-mode plugin during development. */
  readonly VITE_RXDB_DEV_MODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
