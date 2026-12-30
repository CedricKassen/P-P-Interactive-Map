import type { AppDatabase } from './database'
import { collect, type Deleted } from './trash'

/**
 * Deletes a map with everything drawn on it, and takes everyone off it.
 * @returns what was deleted, for `restore`.
 */
export async function deleteMap(db: AppDatabase, mapId: string): Promise<Deleted> {
  const tables = [db.maps, db.placements, db.items, db.rooms, db.connections, db.notes]
  return db.transaction('rw', tables, async () => {
    const deleted: Deleted = []
    for (const table of ['placements', 'items', 'connections', 'rooms', 'notes'] as const) {
      const rows = db[table].where('mapId').equals(mapId)
      deleted.push(...(await collect(table, rows.toArray())))
      await rows.delete()
    }
    const map = await db.maps.get(mapId)
    if (map) deleted.push({ table: 'maps', rows: [map] })
    await db.maps.delete(mapId)
    return deleted
  })
}

export async function renameMap(db: AppDatabase, mapId: string, name: string) {
  await db.maps.update(mapId, { name })
}
