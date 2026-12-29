import type { AppDatabase } from './database'

/**
 * Deletes a catalogue entry unless something still refers to it.
 * @returns whether the entry was deleted.
 */
export async function deleteCatalogueEntry(db: AppDatabase, entryId: string): Promise<boolean> {
  const user = await db.enemies.findOne({ selector: { typeId: entryId } }).exec()
  if (user) return false

  await db.catalogue.findOne(entryId).remove()
  return true
}
