import type { AppDatabase } from './database'

/** Deletes an adventure together with all of its maps. */
export async function deleteAdventure(db: AppDatabase, adventureId: string): Promise<void> {
  // Maps go first, so an interruption never leaves maps without an adventure.
  await db.maps.find({ selector: { adventureId } }).remove()
  await db.adventures.findOne(adventureId).remove()
}
