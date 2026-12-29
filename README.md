# P&P Interactive Map

Offline-first PWA: React + Vite + TypeScript, Dexie on IndexedDB for data, Jotai for UI state.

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

- `src/db/` — the Dexie database (`database.ts` lists the tables and their indexes) and the record
  types (`schemas/`). An `adventure` is the top-level dataset; maps, players, enemies and enemy
  groups each belong to one adventure via `adventureId`. `placements` records which players and
  enemies stand on which map, on which floor, and where. `rooms` and `connections` (doors, hallways,
  stairs) are the floor plan of a map; see `schemas/connection.ts` for what each connection is. The
  `catalogue` is global: its entries (enemy types, items) are referenced by id, e.g. an enemy's
  `typeId`. Writes that touch several tables run in one transaction.
- `src/routes.ts` / `src/paths.ts` — route table and URL builders: `/` (adventures), `/catalogue`,
  `/:adventureId` (its maps, players and enemies), `/:adventureId/:mapId` (one map). Pages live in `src/pages/`, the shared frame in
  `src/layouts/`.
- `src/components/map/` — the map canvas: an endless grid with pan and zoom, drawn on a
  `<canvas>`, showing one floor of the map at a time: its rooms, doors, hallways and stairs, and on
  top the movable tokens of the placed players and enemies. `drawMap.ts` and `drawPlan.ts` paint,
  `view.ts` holds the pan and zoom maths, `plan.ts` the geometry of the floor plan, and
  `editTools.ts` what the pointer does in edit mode. Rooms and connections snap to the grid; tokens
  do not.
- `src/hooks/useDatabase.ts` — the database for components, and live queries that re-run when the
  data they read changes.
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
- Nothing validates records at run time; their shape is the TypeScript types in `src/db/schemas/`.
  To change what is stored, add a new `version()` with an `upgrade` in `src/db/database.ts`.
- The app used to keep its data with RxDB. That data is not migrated: the database has a new name
  and starts empty, and the old databases (`rxdb-dexie-pp-interactive-map…`) are left in the
  browser untouched.
