import { allTables, type AppDatabase } from './database'
import { collect, type Deleted } from './trash'

const CHILDREN = [
  'maps',
  'players',
  'enemies',
  'enemyGroups',
  'placements',
  'items',
  'rooms',
  'connections',
  'notes',
] as const

/**
 * Deletes an adventure together with everything that belongs to it.
 * @returns what was deleted, for `restore`.
 */
export async function deleteAdventure(db: AppDatabase, adventureId: string): Promise<Deleted> {
  return db.transaction('rw', allTables(db), async () => {
    const deleted: Deleted = []
    for (const table of CHILDREN) {
      const rows = db[table].where('adventureId').equals(adventureId)
      deleted.push(...(await collect(table, rows.toArray())))
      await rows.delete()
    }
    const adventure = await db.adventures.get(adventureId)
    if (adventure) deleted.push({ table: 'adventures', rows: [adventure] })
    await db.adventures.delete(adventureId)
    return deleted
  })
}

export async function renameAdventure(db: AppDatabase, adventureId: string, name: string) {
  await db.adventures.update(adventureId, { name })
}
