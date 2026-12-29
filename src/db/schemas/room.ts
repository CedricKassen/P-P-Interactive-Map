/**
 * A rectangular room on one floor of a map.
 *
 * `x`, `y`, `width` and `height` are whole grid cells, not map coordinates:
 * rooms cannot be off the grid. `floor` is 0 for the floor a map starts on,
 * positive above it and negative below. Rooms may overlap; overlapping rooms
 * are shown as one space, which is how an L-shaped room is made.
 *
 * `number` is what the room goes by on the map and in a game master's notes.
 * It is given once, the next free one of its map, and never changes: deleting
 * a room leaves a gap rather than renumbering the others. `name` is optional
 * and shown next to the number.
 */
export type RoomDocType = {
  id: string
  adventureId: string
  mapId: string
  floor: number
  number: number
  name?: string
  x: number
  y: number
  width: number
  height: number
  createdAt: string
}
