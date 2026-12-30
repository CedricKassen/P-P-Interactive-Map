import type { AppDatabase } from './database'
import type { CatalogueEntryDocType, CatalogueKind } from './schemas/catalogueEntry'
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

/** Whether two catalogue entries (or what is to become one) go by the same name, whatever its capitals. */
export const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase()

/**
 * The entry of a kind and name, created if the catalogue has none by that name
 * (whatever its capitals). Joins the transaction of its caller, which must
 * include the catalogue.
 */
async function entryNamed(db: AppDatabase, kind: CatalogueKind, name: string): Promise<string> {
  const entries = await db.catalogue.where('kind').equals(kind).toArray()
  const existing = entries.find((entry) => sameName(entry.name, name))
  if (existing) return existing.id

  const entry: CatalogueEntryDocType = {
    id: crypto.randomUUID(),
    kind,
    name: name.trim(),
    createdAt: new Date().toISOString(),
  }
  await db.catalogue.add(entry)
  return entry.id
}

/** The enemy type of a name, added to the catalogue if it is new (see `entryNamed`). */
export const enemyTypeNamed = (db: AppDatabase, name: string) => entryNamed(db, 'enemy', name)

/**
 * Adds an item to the catalogue by its name, so that copies of it can be put
 * on any map. Does nothing if the catalogue has an item by that name already.
 */
export async function addItemToCatalogue(db: AppDatabase, name: string): Promise<void> {
  await db.transaction('rw', db.catalogue, () => entryNamed(db, 'item', name))
}
