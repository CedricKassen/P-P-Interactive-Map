/** Who can stand on a map. */
export const CHARACTER_KINDS = ['player', 'enemy'] as const

export type CharacterKind = (typeof CHARACTER_KINDS)[number]

/**
 * A player or enemy standing on a map, with its position there.
 *
 * This table is the single record of who is on which map: a character can
 * be placed on any number of maps, but only once per map — the id is derived
 * from map and character (see `placementId`).
 * `x`/`y` are map coordinates; one grid cell is `GRID_SIZE` units wide.
 * `floor` is the floor of the map the character stands on (see `RoomDocType`).
 */
export type PlacementDocType = {
  id: string
  adventureId: string
  mapId: string
  kind: CharacterKind
  /** Id of a player or an enemy, depending on `kind`. */
  characterId: string
  x: number
  y: number
  floor: number
  createdAt: string
}
