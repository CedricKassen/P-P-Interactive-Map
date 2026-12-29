import type { AppDatabase } from './database'

/**
 * Deletes a catalogue entry unless something still refers to it.
 * @returns whether the entry was deleted.
 */
export async function deleteCatalogueEntry(db: AppDatabase, entryId: string): Promise<boolean> {
  return db.transaction('rw', db.catalogue, db.enemies, async () => {
    const user = await db.enemies.where('typeId').equals(entryId).first()
    if (user) return false

    await db.catalogue.delete(entryId)
    return true
  })
}
