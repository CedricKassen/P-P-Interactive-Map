import type { AppDatabase } from './database'

/** Deletes an adventure together with everything that belongs to it. */
export async function deleteAdventure(db: AppDatabase, adventureId: string): Promise<void> {
  // Children go first, so an interruption never leaves data without an adventure.
  const children = [db.maps, db.players, db.enemies, db.enemyGroups]
  await Promise.all(
    children.map((collection) => collection.find({ selector: { adventureId } }).remove()),
  )
  await db.adventures.findOne(adventureId).remove()
}
