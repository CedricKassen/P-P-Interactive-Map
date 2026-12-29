import { allTables, type AppDatabase } from './database'

/** Deletes an adventure together with everything that belongs to it. */
export async function deleteAdventure(db: AppDatabase, adventureId: string): Promise<void> {
  await db.transaction('rw', allTables(db), async () => {
    const children = [
      db.maps,
      db.players,
      db.enemies,
      db.enemyGroups,
      db.placements,
      db.rooms,
      db.connections,
    ]
    for (const table of children) await table.where('adventureId').equals(adventureId).delete()
    await db.adventures.delete(adventureId)
  })
}
