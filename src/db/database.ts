import { Dexie, type EntityTable } from 'dexie'
import { installChangeFeed } from '../sync/feed'
import type { AdventureDocType } from './schemas/adventure'
import type { CatalogueEntryDocType } from './schemas/catalogueEntry'
import type { ConnectionDocType } from './schemas/connection'
import type { EnemyDocType } from './schemas/enemy'
import type { EnemyGroupDocType } from './schemas/enemyGroup'
import type { ItemDocType } from './schemas/item'
import type { MapDocType } from './schemas/map'
import type { NoteDocType } from './schemas/note'
import type { PlacementDocType } from './schemas/placement'
import type { PlayerDocType } from './schemas/player'
import type { RoomDocType } from './schemas/room'

export type AppTables = {
  /** Global: shared by all adventures. */
  catalogue: EntityTable<CatalogueEntryDocType, 'id'>
  adventures: EntityTable<AdventureDocType, 'id'>
  maps: EntityTable<MapDocType, 'id'>
  players: EntityTable<PlayerDocType, 'id'>
  enemies: EntityTable<EnemyDocType, 'id'>
  enemyGroups: EntityTable<EnemyGroupDocType, 'id'>
  /** Which players, enemies and items are on which map, and where. */
  placements: EntityTable<PlacementDocType, 'id'>
  /** The items lying on each map. */
  items: EntityTable<ItemDocType, 'id'>
  /** The floor plan of each map: rooms, and the doors, hallways and stairs that connect them. */
  rooms: EntityTable<RoomDocType, 'id'>
  connections: EntityTable<ConnectionDocType, 'id'>
  /** The game master's sticky notes on each map. */
  notes: EntityTable<NoteDocType, 'id'>
}

export type AppDatabase = Dexie & AppTables

/**
 * Not the name the app used while its data was kept by RxDB. That data is not
 * carried over; it stays in the browser, untouched, in databases whose names
 * start with "rxdb-dexie-pp-interactive-map".
 */
export const DATABASE_NAME = 'pp-interactive-map-v2'

/**
 * Per table: the primary key, then what can be looked up. A compound index
 * such as `[adventureId+name]` also serves lookups by its first part alone,
 * and returns them sorted by the second.
 *
 * The shape of the records is in `schemas/`; nothing checks it at run time.
 * To change what is stored, add a `version(n + 1)` below with the new indexes
 * and an `upgrade` that rewrites existing records. Never edit a version that
 * has shipped: the app would fail to open for anyone with existing data.
 */
const STORES_V1: Record<Exclude<keyof AppTables, 'notes' | 'items'>, string> = {
  catalogue: 'id, [kind+name]',
  adventures: 'id, name',
  maps: 'id, [adventureId+name]',
  players: 'id, [adventureId+name]',
  enemies: 'id, [adventureId+name], groupId, typeId',
  enemyGroups: 'id, [adventureId+createdAt]',
  placements: 'id, adventureId, mapId, characterId',
  rooms: 'id, adventureId, mapId',
  connections: 'id, adventureId, mapId, roomId, toRoomId',
}

/** Added with version 3. */
const STORES_V3: Record<'notes', string> = {
  notes: 'id, adventureId, mapId',
}

/** Added with version 5. */
const STORES_V5: Record<'items', string> = {
  items: 'id, adventureId, mapId',
}

/** Every table: for transactions that reach across all of them. */
export const allTables = (db: AppDatabase) =>
  (Object.keys({ ...STORES_V1, ...STORES_V3, ...STORES_V5 }) as (keyof AppTables)[]).map(
    (name) => db[name],
  )

export type CreateDatabaseOptions = {
  name?: string
}

/** Opens the database in IndexedDB, creating or upgrading it as needed. */
export async function createDatabase({
  name = DATABASE_NAME,
}: CreateDatabaseOptions = {}): Promise<AppDatabase> {
  const db = new Dexie(name) as AppDatabase
  db.version(1).stores(STORES_V1)
  // Rooms get a number of their own (see `RoomDocType`): until now it was their
  // place in the order of creation, so that order is what they are numbered by.
  db.version(2).upgrade(async (tx) => {
    const rooms = await tx.table<RoomDocType>('rooms').toArray()
    rooms.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    const last = new Map<string, number>()
    for (const room of rooms) {
      const number = (last.get(room.mapId) ?? 0) + 1
      last.set(room.mapId, number)
      await tx.table('rooms').update(room.id, { number })
    }
  })
  db.version(3).stores(STORES_V3)
  // Notes get a colour and a size of their own and are placed by their corner: until now they
  // were all one size on screen, around the position that was stored.
  db.version(4).upgrade(async (tx) => {
    await tx
      .table<NoteDocType>('notes')
      .toCollection()
      .modify((note) => {
        if (note.width !== undefined) return
        note.color = '#fde68a'
        note.width = 150
        note.height = 100
        note.x -= note.width / 2
        note.y -= note.height / 2
      })
  })
  db.version(5).stores(STORES_V5)
  // Reports what is written, for a session shared with other devices (see `src/sync/`).
  installChangeFeed(db)
  await db.open()
  return db
}

/**
 * Asks the browser not to evict this origin's storage under disk pressure.
 * Without it, IndexedDB counts as "best effort" and may be cleared.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!('storage' in navigator) || !navigator.storage.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
