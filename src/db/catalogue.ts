import type { AppDatabase } from './database'
import type { CatalogueEntryDocType } from './schemas/catalogueEntry'
import type { Deleted } from './trash'

/**
 * Deletes a catalogue entry unless something still refers to it.
 * @returns what was deleted, for `restore`; null if the entry is in use and was kept.
 */
export async function deleteCatalogueEntry(
  db: AppDatabase,
  entryId: string,
): Promise<Deleted | null> {
  return db.transaction('rw', db.catalogue, db.enemies, async () => {
    const user = await db.enemies.where('typeId').equals(entryId).first()
    if (user) return null

    const entry = await db.catalogue.get(entryId)
    await db.catalogue.delete(entryId)
    return entry ? [{ table: 'catalogue', rows: [entry] }] : []
  })
}

/**
 * The enemy type of a name, created if the catalogue has none by that name
 * (whatever its capitals). Joins the transaction of its caller, which must
 * include the catalogue.
 */
export async function enemyTypeNamed(db: AppDatabase, name: string): Promise<string> {
  const wanted = name.trim().toLocaleLowerCase()
  const types = await db.catalogue.where('kind').equals('enemy').toArray()
  const existing = types.find((type) => type.name.toLocaleLowerCase() === wanted)
  if (existing) return existing.id

  const entry: CatalogueEntryDocType = {
    id: crypto.randomUUID(),
    kind: 'enemy',
    name: name.trim(),
    createdAt: new Date().toISOString(),
  }
  await db.catalogue.add(entry)
  return entry.id
}
