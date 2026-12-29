/**
 * A rectangular room on one floor of a map.
 *
 * `x`, `y`, `width` and `height` are whole grid cells, not map coordinates:
 * rooms cannot be off the grid. `floor` is 0 for the floor a map starts on,
 * positive above it and negative below. Rooms may overlap; overlapping rooms
 * are shown as one space, which is how an L-shaped room is made.
 */
export type RoomDocType = {
  id: string
  adventureId: string
  mapId: string
  floor: number
  x: number
  y: number
  width: number
  height: number
  createdAt: string
}
