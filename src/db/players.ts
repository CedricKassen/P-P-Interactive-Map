import type { AppDatabase } from './database'

/** Deletes a player and takes it off every map. */
export async function deletePlayer(db: AppDatabase, playerId: string): Promise<void> {
  await db.transaction('rw', db.players, db.placements, async () => {
    await db.placements.where('characterId').equals(playerId).delete()
    await db.players.delete(playerId)
  })
}
