import type { AppDatabase } from './database'
import type { CharacterKind } from './schemas/placement'

/** Width and height of one grid cell, in map coordinates. */
export const GRID_SIZE = 50

export type Point = { x: number; y: number }

const pointOf = ({ x, y }: Point): Point => ({ x, y })

/** One placement per character and map, so the pair is the identity. */
export function placementId(mapId: string, characterId: string): string {
  return `${mapId}:${characterId}`
}

type PlaceOnMapOptions = {
  adventureId: string
  mapId: string
  kind: CharacterKind
  characterId: string
  /** Where on the map to put the character. */
  at: Point
  /** Defaults to the floor a map starts on. */
  floor?: number
}

/** Puts a player or enemy on a map. Does nothing if it is already there. */
export async function placeOnMap(
  db: AppDatabase,
  { adventureId, mapId, kind, characterId, at, floor = 0 }: PlaceOnMapOptions,
): Promise<void> {
  const id = placementId(mapId, characterId)
  await db.transaction('rw', db.placements, async () => {
    if (await db.placements.get(id)) return

    await db.placements.add({
      id,
      adventureId,
      mapId,
      kind,
      characterId,
      x: at.x,
      y: at.y,
      floor,
      createdAt: new Date().toISOString(),
    })
  })
}

export async function movePlacement(db: AppDatabase, id: string, to: Point): Promise<void> {
  await db.placements.update(id, { x: to.x, y: to.y })
}

/**
 * Says where a placement that is headed for a position on a floor comes to
 * stand: for whoever cannot stand just anywhere (see `confine.ts`).
 */
export type Settle = (floor: number, to: Point) => Point

/**
 * Moves a placement relative to wherever it is stored right now. Unlike
 * `movePlacement`, several of these in quick succession add up, even when the
 * caller has not seen the result of the previous one yet. `settle` has the
 * last word on where each step ends.
 */
export async function nudgePlacement(
  db: AppDatabase,
  id: string,
  by: Point,
  settle?: Settle,
): Promise<void> {
  await db.placements
    .where('id')
    .equals(id)
    .modify((placement) => {
      const to = { x: placement.x + by.x, y: placement.y + by.y }
      Object.assign(placement, settle ? settle(placement.floor, to) : to)
    })
}

/**
 * Moves a placement `by` floors up (or, if negative, down). It keeps its
 * position, unless `settle` says it cannot stand there on that floor.
 */
export async function changePlacementFloor(
  db: AppDatabase,
  id: string,
  by: number,
  settle?: Settle,
): Promise<void> {
  await db.placements
    .where('id')
    .equals(id)
    .modify((placement) => {
      placement.floor += by
      if (settle) Object.assign(placement, settle(placement.floor, pointOf(placement)))
    })
}

/** Takes a player, an enemy or an item off a map. An item is deleted with it: it exists on its map only. */
export async function removePlacement(db: AppDatabase, id: string): Promise<void> {
  await db.transaction('rw', db.placements, db.items, async () => {
    const placement = await db.placements.get(id)
    if (!placement) return
    await db.placements.delete(id)
    if (placement.kind === 'item') await db.items.delete(placement.characterId)
  })
}

export async function removeFromMap(db: AppDatabase, mapId: string, characterId: string) {
  await removePlacement(db, placementId(mapId, characterId))
}
