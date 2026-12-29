import type { AppDatabase } from './database'
import { collect, type Deleted } from './trash'

/**
 * Deletes a player and takes it off every map.
 * @returns what was deleted, for `restore`.
 */
export async function deletePlayer(db: AppDatabase, playerId: string): Promise<Deleted> {
  return db.transaction('rw', db.players, db.placements, async () => {
    const placements = db.placements.where('characterId').equals(playerId)
    const deleted = await collect('placements', placements.toArray())
    await placements.delete()
    const player = await db.players.get(playerId)
    if (player) deleted.push({ table: 'players', rows: [player] })
    await db.players.delete(playerId)
    return deleted
  })
}
