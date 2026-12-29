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

- `src/db/` — RxDB database and collection schemas. An `adventure` is the top-level dataset; maps,
  players, enemies and enemy groups each belong to one adventure via `adventureId`. The
  `catalogue` is global: its entries (enemy types, items) are referenced by id, e.g. an enemy's
  `typeId`.
- `src/routes.ts` / `src/paths.ts` — route table and URL builders: `/` (adventures), `/catalogue`,
  `/:adventureId` (its maps, players and enemies), `/:adventureId/:mapId` (one map). Pages live in `src/pages/`, the shared frame in
  `src/layouts/`.
- `src/state/` — Jotai atoms. `databaseAtom` opens the database; components suspend on it.
- `src/i18n/` — i18next setup and the bundled `en`/`de` translations. `en.ts` is the source of
  truth for keys; a key missing from `de.ts` is a type error.
- `src/components/PwaStatus.tsx` — registers the service worker and prompts for updates.
- `vite.config.ts` — Vite, PWA manifest/precache and Vitest configuration.

## Notes

- Routes use the History API. Offline, the service worker answers every navigation with
  `index.html`; for the very first online visit to a deep link, the host must do the same
  (SPA fallback).
- Everything Vite emits is precached, so the app starts with no network after the first visit.
- Schema validation runs in development only. Set `VITE_RXDB_DEV_MODE=true` (e.g. in
  `.env.local`) to also load RxDB's dev-mode plugin for readable error messages; it is off by
  default because it embeds a tracking iframe pointing at rxdb.info.
