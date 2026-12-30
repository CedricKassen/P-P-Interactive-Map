import type { AppDatabase } from './database'
import { placementId, type Point } from './placements'
import type { ItemDocType } from './schemas/item'
import { collect, type Deleted } from './trash'

/** The colour a new item gets. */
export const ITEM_COLOR = '#f59e0b'

type AddItemOptions = {
  /** Chosen by the caller, who can then select the item before it has arrived from storage. */
  id: string
  adventureId: string
  mapId: string
  name: string
  /** Where on the map to put the item. Unlike players, items lie wherever they are put. */
  at: Point
  floor: number
}

/**
 * Puts a new item on a map: the item and its placement, in one transaction, so
 * there is never one without the other. Its token goes by the id of the
 * placement, which is `placementId(mapId, id)`.
 */
export async function addItemToMap(
  db: AppDatabase,
  { id, adventureId, mapId, name, at, floor }: AddItemOptions,
): Promise<void> {
  const createdAt = new Date().toISOString()
  await db.transaction('rw', db.items, db.placements, async () => {
    await db.items.add({ id, adventureId, mapId, name: name.trim(), color: ITEM_COLOR, createdAt })
    await db.placements.add({
      id: placementId(mapId, id),
      adventureId,
      mapId,
      kind: 'item',
      characterId: id,
      x: at.x,
      y: at.y,
      floor,
      createdAt,
    })
  })
}

/** Changes what an item on a map is called, its colour, or whether it was picked up. */
export type ItemChanges = Partial<Pick<ItemDocType, 'name' | 'color' | 'pickedUp'>>

export async function updateItem(db: AppDatabase, id: string, changes: ItemChanges): Promise<void> {
  await db.items.update(id, changes)
}

/**
 * Deletes an item, which takes it off its map.
 * @returns what was deleted, for `restore`.
 */
export async function deleteItem(db: AppDatabase, itemId: string): Promise<Deleted> {
  return db.transaction('rw', db.items, db.placements, async () => {
    const placements = db.placements.where('characterId').equals(itemId)
    const deleted = await collect('placements', placements.toArray())
    await placements.delete()
    const item = await db.items.get(itemId)
    if (item) deleted.push({ table: 'items', rows: [item] })
    await db.items.delete(itemId)
    return deleted
  })
}
