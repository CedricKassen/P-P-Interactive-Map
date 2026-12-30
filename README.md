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
  groups each belong to one adventure via `adventureId`. `placements` records which players,
  enemies and items are on which map, on which floor, and where. `items` are the things lying on
  a map: each belongs to that one map, is placed from the list beside it (by name, or as a copy of
  a catalogue item) and is deleted when it is taken off. A copy keeps no tie to the catalogue;
  the bar of a selected item adds it there by name. The adventure page lists them with their map. `rooms` and `connections` (doors, hallways,
  stairs) are the floor plan of a map; see `schemas/connection.ts` for what each connection is. The
  `catalogue` is global: its entries (enemy types, items) are referenced by id, e.g. an enemy's
  `typeId`. A player is a character: its name, who plays it and its life points. An enemy has
  life points, an attack value, spell points and an initiative bonus, none of which has to be set,
  and a list of what it drops when killed: names, typed or taken from the catalogue's items, with
  no tie to the catalogue. All of these are edited on the adventure page. An enemy can be marked
  as slain and an item as picked up, there or in the bar of its token on a map: it stays where it
  is and its token is drawn faded and crossed out.
  Beside a map, in the editor and while running a session, the panel
  shows the selected token's own inspector (`CharacterInspector.tsx`, `ItemInspector.tsx`) with
  the same fields. What an enemy drops is changed only in the editor (and on the adventure page):
  a session shows the list to read, the table view only once the enemy is slain. In the table view that inspector is all the panel shows, and only while
  a token is selected; in the game master view its place says so when none is.
  Writes that touch several tables run in one transaction.
- `src/routes.ts` / `src/paths.ts` — route table and URL builders: `/` (adventures), `/catalogue`,
  `/:adventureId` (its maps, players and enemies), `/:adventureId/:mapId` (a map as run at the
  table) and `/:adventureId/:mapId/edit` (the same map with the drawing tools). Pages live in
  `src/pages/`; `src/layouts/PageLayout.tsx` is the frame of the list pages, the two map screens
  fill the window themselves.
- `src/components/map/` — the map. `MapWorkspace.tsx` is both map screens: the bar, the tools, the
  inspector, the list of players and enemies, and everything that lies over the map (floors, zoom,
  the bar of the selected token). `MapCanvas.tsx` is the canvas alone: an endless grid with pan and
  zoom showing one floor at a time, its rooms, doors, hallways and stairs, and on top the tokens.
  `drawMap.ts` and `drawPlan.ts` paint, `view.ts` holds the pan, zoom and fit maths, `plan.ts` the
  geometry of the floor plan, `editTools.ts` what the pointer does with each tool (the actor tool only changes the panel beside the map: it lists the players, enemies and items to place), and
  `planActions.ts` the same additions without a pointer (a door in a wall, a hallway between two
  rooms), and `reveal.ts` which tokens the players may see in the table view: their own, and
  enemies and items only while a player stands in the same room. `confine.ts` keeps players inside
  the rooms, hallways and stairs of a floor unless it has no rooms or a door that leads outside;
  enemies and items can be anywhere.
  `drawNotes.ts` paints the game master's sticky notes (`notes` in the database: a text, a
  colour, a size in map coordinates so that they zoom with the map, open or completed, shown
  or hidden) with a box on each to tick it off. They are placed, written and moved in the editor
  (`NoteInspector.tsx`). In the editor and while running a session they are ticked off and
  hidden, one by one (`NoteBar.tsx` for a note tapped during a session) or all at once, and
  listed with the hidden ones included (`NotesPanel.tsx`). The table view never shows them. Rooms and connections snap to the grid;
  tokens do not. Whatever is on the canvas also
  has a hidden button inside it, and every action a way that is not a drag.
- `src/db/history.ts` — undo and redo for one map while it is open. Kept in memory, not stored:
  it records what an action changed in the map's rooms, connections, placements, items and notes.
- `src/state/toasts.ts` / `src/components/Toaster.tsx` — short messages over the page.
- Deleting: the functions in `src/db/` that delete return what they took away (`src/db/trash.ts`),
  and `src/hooks/useDeleteWithUndo.ts` offers it back in a toast. Only adventures and maps with
  something on them ask first (`src/components/ui/ConfirmDialog.tsx`), and say what goes along.
- `src/hooks/usePointerDrag.ts` — dragging out of a list with pointer events (tokens onto the map,
  enemies onto groups). The app does not use HTML drag and drop.
- `src/hooks/useLocalSetting.ts` — settings of this device (`localStorage`), not of the data: the
  floor and view a map was left at, table view, keeping the screen on.
- `src/hooks/useDatabase.ts` — the database for components, and live queries that re-run when the
  data they read changes.
- `src/sync/` — a session shared between devices: one hosts an adventure of its own, the others
  join and work on a copy of it: the adventure, all that belongs to it, and the catalogue. The
  host's other adventures never leave it, and a guest cannot change or delete them. `feed.ts`
  makes the database report what every transaction wrote, as whole records and deleted ids, and
  repeats such changes from elsewhere. `session.ts` is the exchange: a guest gets the adventure,
  then each tells the other what it writes; the host decides the order, so when two change the
  same record at once, all end up with the change that reached the host last. The host can also
  tell the guests what to look at (a map, a floor and a part of it): once, or all the time while
  they follow it. `peer.ts` carries the messages over WebRTC, straight from device to device;
  only to find each other do they need a PeerJS server (the public one, or your own in
  `VITE_PEER_SERVER`), and so the internet for a moment. `src/state/session.ts` runs it for the
  app: a guest's copy is a database of its own (`pp-interactive-map-session`), shown in place of
  the device's data while the session lasts and deleted on leaving; a reload picks the session
  up again, on the host under the same code. `src/components/session/` is the dialog (code, link
  and QR code to join) and what goes with it on every screen: it keeps a guest inside the shared
  adventure and takes it to the map the host shows. Undo and the table view stay each device's
  own, and so do the floor and view of a map unless the host directs them.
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
