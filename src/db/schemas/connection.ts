/** The four walls of a room. */
export const SIDES = ['north', 'east', 'south', 'west'] as const
export const STAIRS_DIRECTIONS = ['up', 'down'] as const

export type Side = (typeof SIDES)[number]
export type StairsDirection = (typeof STAIRS_DIRECTIONS)[number]

/**
 * What every connection has. A connection belongs to a room (`roomId`): it is
 * positioned relative to that room, so it moves with it, and it is deleted
 * with it. Positions are whole grid cells, like those of rooms. A position
 * that a room has since shrunk away from is shown at the nearest cell that is
 * left; nothing is rewritten.
 */
type ConnectionBase = {
  id: string
  adventureId: string
  mapId: string
  roomId: string
  createdAt: string
}

/**
 * A door is one cell wide and sits in the wall `side` of its room, `offset`
 * cells from the wall's top or left end. What lies behind it (another room, a
 * hallway, the outside) is not stored; it follows from what is drawn there.
 */
export type DoorDocType = ConnectionBase & { kind: 'door'; side: Side; offset: number }

/**
 * A hallway joins two rooms on the same floor and is deleted when either is.
 * Only its ends are stored: a cell in each room, counted from that room's
 * top-left cell (`x`/`y` in `roomId`, `toX`/`toY` in `toRoomId`). It is one
 * cell wide and runs between the two cells with a single corner, leaving the
 * first room horizontally if `horizontalFirst`, else vertically. Because the
 * route is derived, a hallway follows both its rooms.
 */
export type HallwayDocType = ConnectionBase & {
  kind: 'hallway'
  x: number
  y: number
  toRoomId: string
  toX: number
  toY: number
  horizontalFirst: boolean
}

/**
 * Stairs take up one cell, `x`/`y` cells from the room's top-left cell, and
 * lead from the room's floor one floor `direction`. They come out at the same
 * place on that floor, whether or not there is a room there (yet).
 */
export type StairsDocType = ConnectionBase & {
  kind: 'stairs'
  x: number
  y: number
  direction: StairsDirection
}

/** What connects rooms. The three kinds share a table and are told apart by `kind`. */
export type ConnectionDocType = DoorDocType | HallwayDocType | StairsDocType
