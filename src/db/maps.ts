import type { AppDatabase } from './database'

/** Deletes a map with everything drawn on it, and takes everyone off it. */
export async function deleteMap(db: AppDatabase, mapId: string): Promise<void> {
  await db.transaction('rw', db.maps, db.placements, db.rooms, db.connections, async () => {
    for (const table of [db.placements, db.connections, db.rooms]) {
      await table.where('mapId').equals(mapId).delete()
    }
    await db.maps.delete(mapId)
  })
}
