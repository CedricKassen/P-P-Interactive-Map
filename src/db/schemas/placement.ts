/** Who can stand on a map. */
export const CHARACTER_KINDS = ['player', 'enemy'] as const

export type CharacterKind = (typeof CHARACTER_KINDS)[number]

/** What can be on a map: the characters, and items (see `ItemDocType`). */
export const PLACEMENT_KINDS = [...CHARACTER_KINDS, 'item'] as const

export type PlacementKind = (typeof PLACEMENT_KINDS)[number]

/**
 * A player, an enemy or an item on a map, with its position there.
 *
 * This table is the single record of who is on which map: a character can
 * be placed on any number of maps, but only once per map — the id is derived
 * from map and character (see `placementId`). An item belongs to one map and
 * has exactly one placement, on that map.
 * `x`/`y` are map coordinates; one grid cell is `GRID_SIZE` units wide.
 * `floor` is the floor of the map the character stands on (see `RoomDocType`).
 */
export type PlacementDocType = {
  id: string
  adventureId: string
  mapId: string
  kind: PlacementKind
  /** Id of a player, an enemy or an item, depending on `kind`. */
  characterId: string
  x: number
  y: number
  floor: number
  createdAt: string
}
