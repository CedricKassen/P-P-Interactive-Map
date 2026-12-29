import type { AppDatabase } from './database'
import type { CharacterKind } from './schemas/placement'

/** Width and height of one grid cell, in map coordinates. */
export const GRID_SIZE = 50

export type Point = { x: number; y: number }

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
 * Moves a placement relative to wherever it is stored right now. Unlike
 * `movePlacement`, several of these in quick succession add up, even when the
 * caller has not seen the result of the previous one yet.
 */
export async function nudgePlacement(db: AppDatabase, id: string, by: Point): Promise<void> {
  await db.placements
    .where('id')
    .equals(id)
    .modify((placement) => {
      placement.x += by.x
      placement.y += by.y
    })
}

/** Moves a placement `by` floors up (or, if negative, down). It keeps its position. */
export async function changePlacementFloor(db: AppDatabase, id: string, by: number): Promise<void> {
  await db.placements
    .where('id')
    .equals(id)
    .modify((placement) => {
      placement.floor += by
    })
}

export async function removePlacement(db: AppDatabase, id: string): Promise<void> {
  await db.placements.delete(id)
}

export async function removeFromMap(db: AppDatabase, mapId: string, characterId: string) {
  await removePlacement(db, placementId(mapId, characterId))
}
