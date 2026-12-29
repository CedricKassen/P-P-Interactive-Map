import { addRxPlugin, createRxDatabase, type RxDatabase, type RxStorage } from 'rxdb'
import { getRxStorageDexie } from 'rxdb/plugins/storage-dexie'
import { adventureSchema, type AdventureCollection } from './schemas/adventure'
import { enemySchema, type EnemyCollection } from './schemas/enemy'
import { enemyGroupSchema, type EnemyGroupCollection } from './schemas/enemyGroup'
import { mapSchema, type MapCollection } from './schemas/map'
import { playerSchema, type PlayerCollection } from './schemas/player'

export type AppCollections = {
  adventures: AdventureCollection
  maps: MapCollection
  players: PlayerCollection
  enemies: EnemyCollection
  enemyGroups: EnemyGroupCollection
}

export type AppDatabase = RxDatabase<AppCollections>

export const DATABASE_NAME = 'pp-interactive-map'

type AnyStorage = RxStorage<unknown, unknown>

/**
 * In development every write is validated against the collection schema.
 * The validator is loaded lazily so that it stays out of the production bundle.
 *
 * RxDB's dev-mode plugin (readable error messages, schema sanity checks) is
 * opt-in via VITE_RXDB_DEV_MODE=true, because it embeds a tracking iframe
 * pointing at rxdb.info into the page.
 */
async function withDevTools(storage: AnyStorage): Promise<AnyStorage> {
  if (!import.meta.env.DEV) return storage

  if (import.meta.env.VITE_RXDB_DEV_MODE === 'true') {
    const { RxDBDevModePlugin, disableWarnings } = await import('rxdb/plugins/dev-mode')
    disableWarnings()
    addRxPlugin(RxDBDevModePlugin)
  }

  const { wrappedValidateAjvStorage } = await import('rxdb/plugins/validate-ajv')
  return wrappedValidateAjvStorage({ storage })
}

export type CreateDatabaseOptions = {
  name?: string
  /** Defaults to IndexedDB (via Dexie). */
  storage?: AnyStorage
}

export async function createDatabase({
  name = DATABASE_NAME,
  storage = getRxStorageDexie(),
}: CreateDatabaseOptions = {}): Promise<AppDatabase> {
  const db = await createRxDatabase<AppCollections>({
    name,
    storage: await withDevTools(storage),
    // Keeps the instance alive across Vite HMR reloads of this module.
    closeDuplicates: import.meta.env.DEV,
  })

  await db.addCollections({
    adventures: { schema: adventureSchema },
    maps: { schema: mapSchema },
    players: { schema: playerSchema },
    enemies: { schema: enemySchema },
    enemyGroups: { schema: enemyGroupSchema },
  })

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
