/**
 * An item lying on a map: a chest, a key, a potion. It belongs to that map
 * alone and is deleted when it is taken off it. Where it lies is a placement
 * of kind "item" (see `PlacementDocType`), so it is moved like everyone else.
 *
 * An item placed from the global catalogue is a copy of the entry: nothing
 * ties the two together afterwards, and either can be renamed or deleted
 * without the other.
 */
export type ItemDocType = {
  id: string
  adventureId: string
  mapId: string
  name: string
  /** CSS hex colour, e.g. "#f59e0b". */
  color: string
  /** Whether the players have picked it up. It stays on its map, and is shown faded. */
  pickedUp?: boolean
  createdAt: string
}
