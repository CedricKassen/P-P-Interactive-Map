# P&P Interactive Map

Offline-first PWA: React + Vite + TypeScript, RxDB on IndexedDB for data, Jotai for UI state.

## Getting started

Only [pnpm](https://pnpm.io) is required. The Node.js version is pinned in `package.json`
(`devEngines.runtime`) and pnpm downloads it on first install.

```sh
pnpm install
pnpm dev
```

| Script                              | What it does                                          |
| ----------------------------------- | ----------------------------------------------------- |
| `pnpm dev`                          | Dev server (no service worker)                        |
| `pnpm build`                        | Typecheck and build to `dist/`, incl. service worker  |
| `pnpm preview`                      | Serve the production build — use this to test offline |
| `pnpm test` / `pnpm test:watch`     | Vitest (jsdom + fake-indexeddb)                       |
| `pnpm lint` / `pnpm lint:fix`       | ESLint                                                |
| `pnpm format` / `pnpm format:check` | Prettier                                              |
| `pnpm typecheck`                    | `tsc -b`                                              |

## Layout

- `src/db/` — RxDB database and collection schemas. `places` is a placeholder collection.
- `src/state/` — Jotai atoms. `databaseAtom` opens the database; components suspend on it.
- `src/components/PwaStatus.tsx` — registers the service worker and prompts for updates.
- `vite.config.ts` — Vite, PWA manifest/precache and Vitest configuration.

## Notes

- Everything Vite emits is precached, so the app starts with no network after the first visit.
- Schema validation runs in development only. Set `VITE_RXDB_DEV_MODE=true` (e.g. in
  `.env.local`) to also load RxDB's dev-mode plugin for readable error messages; it is off by
  default because it embeds a tracking iframe pointing at rxdb.info.
