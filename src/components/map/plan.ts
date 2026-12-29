import type { Cell, CellRect, PlanItemKind } from '../../db/plan'
import { GRID_SIZE, type Point } from '../../db/placements'
import type { ConnectionDocType, Side, StairsDirection } from '../../db/schemas/connection'

/**
 * The geometry of a floor plan. Everything here is measured in grid cells:
 * whole numbers name a cell (or, for an edge, a grid line), fractions a
 * position inside one. No pixels and no painting.
 */

export type PlanRoom = CellRect & { id: string; floor: number; number: number; name?: string }
export type PlanDoor = { id: string; roomId: string; side: Side; offset: number }
export type PlanHallway = {
  id: string
  roomId: string
  x: number
  y: number
  toRoomId: string
  toX: number
  toY: number
  horizontalFirst: boolean
}
export type PlanStairs = {
  id: string
  roomId: string
  x: number
  y: number
  direction: StairsDirection
}

/** A map's floor plan as it is stored: all floors, connections relative to their rooms. */
export type Plan = {
  /** In the order they were created: later rooms lie on top. */
  rooms: PlanRoom[]
  doors: PlanDoor[]
  hallways: PlanHallway[]
  stairs: PlanStairs[]
}

/** Sorts stored connections by kind. */
export function planOf(rooms: PlanRoom[], connections: ConnectionDocType[]): Plan {
  const ofKind = <K extends ConnectionDocType['kind']>(kind: K) =>
    connections.filter((c): c is Extract<ConnectionDocType, { kind: K }> => c.kind === kind)
  return { rooms, doors: ofKind('door'), hallways: ofKind('hallway'), stairs: ofKind('stairs') }
}

/** One cell-long piece of a grid line, starting at grid point (x, y) and running down or right. */
export type Edge = { x: number; y: number; vertical: boolean }

export type FloorDoor = { id: string; roomId: string; edge: Edge }
/** A hallway as the two straight runs of cells either side of its corner. */
export type FloorHallway = { id: string; legs: CellRect[] }
/** `up`: whether the stairs lead up from the floor they are shown on. */
export type FloorStairs = { id: string; cell: Cell; up: boolean }

/** What there is on one floor, with every connection worked out to where it actually is. */
export type FloorPlan = {
  rooms: PlanRoom[]
  doors: FloorDoor[]
  hallways: FloorHallway[]
  stairs: FloorStairs[]
}

export type PlanSelection = { kind: PlanItemKind; id: string }

/** The cell-based position of a map position. */
export function mapToCells(point: Point): Point {
  return { x: point.x / GRID_SIZE, y: point.y / GRID_SIZE }
}

export function cellAt(position: Point): Cell {
  return { x: Math.floor(position.x), y: Math.floor(position.y) }
}

/** The smallest rectangle of cells that contains both cells. */
export function rectBetween(a: Cell, b: Cell): CellRect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x) + 1,
    height: Math.abs(a.y - b.y) + 1,
  }
}

export function contains(rect: CellRect, cell: Cell): boolean {
  return (
    cell.x >= rect.x &&
    cell.x < rect.x + rect.width &&
    cell.y >= rect.y &&
    cell.y < rect.y + rect.height
  )
}

export function sameRect(a: CellRect, b: CellRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max)

/** The cell of a room that a connection's stored offset refers to. */
export function cellInRoom(room: CellRect, offset: Cell): Cell {
  return {
    x: room.x + clamp(offset.x, room.width - 1),
    y: room.y + clamp(offset.y, room.height - 1),
  }
}

export function doorEdge(room: CellRect, side: Side, offset: number): Edge {
  if (side === 'north' || side === 'south') {
    return {
      x: room.x + clamp(offset, room.width - 1),
      y: side === 'north' ? room.y : room.y + room.height,
      vertical: false,
    }
  }
  return {
    x: side === 'west' ? room.x : room.x + room.width,
    y: room.y + clamp(offset, room.height - 1),
    vertical: true,
  }
}

export function hallwayLegs(from: Cell, to: Cell, horizontalFirst: boolean): CellRect[] {
  const corner = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
  return [rectBetween(from, corner), rectBetween(corner, to)]
}

/** Works out what is on one floor. Connections whose room is missing are left out. */
export function resolveFloor(plan: Plan, floor: number): FloorPlan {
  const roomById = new Map(plan.rooms.map((room) => [room.id, room]))
  const onFloor = (id: string) => {
    const room = roomById.get(id)
    return room?.floor === floor ? room : undefined
  }

  return {
    rooms: plan.rooms.filter((room) => room.floor === floor),
    doors: plan.doors.flatMap((door) => {
      const room = onFloor(door.roomId)
      return room
        ? [{ id: door.id, roomId: room.id, edge: doorEdge(room, door.side, door.offset) }]
        : []
    }),
    hallways: plan.hallways.flatMap((hallway) => {
      const from = onFloor(hallway.roomId)
      const to = onFloor(hallway.toRoomId)
      if (!from || !to) return []
      const legs = hallwayLegs(
        cellInRoom(from, hallway),
        cellInRoom(to, { x: hallway.toX, y: hallway.toY }),
        hallway.horizontalFirst,
      )
      return [{ id: hallway.id, legs }]
    }),
    stairs: plan.stairs.flatMap((stairs) => {
      const room = roomById.get(stairs.roomId)
      if (!room) return []
      const leadsUp = stairs.direction === 'up'
      // Stairs are shown on the floor of their room and on the floor they lead to.
      const here = room.floor === floor
      const there = room.floor + (leadsUp ? 1 : -1) === floor
      if (!here && !there) return []
      return [{ id: stairs.id, cell: cellInRoom(room, stairs), up: here ? leadsUp : !leadsUp }]
    }),
  }
}

/** The topmost room at a position, if any. */
export function roomAt(rooms: PlanRoom[], position: Point): PlanRoom | undefined {
  const cell = cellAt(position)
  return rooms.findLast((room) => contains(room, cell))
}

export type DoorSpot = { roomId: string; side: Side; offset: number; edge: Edge }

/** How close to a wall, in cells, a position has to be to mean that wall. */
const WALL_REACH = 0.4

/**
 * Where a door would go for a position: on the nearest wall of a room, in the
 * room the position is in or, from outside, the room on the other side.
 */
export function doorSpotAt(rooms: PlanRoom[], position: Point): DoorSpot | undefined {
  const cell = cellAt(position)
  const inCell = { x: position.x - cell.x, y: position.y - cell.y }
  // The four sides of the cell under the pointer, nearest first.
  const sides: { side: Side; distance: number; beyond: Cell }[] = [
    { side: 'north' as const, distance: inCell.y, beyond: { x: cell.x, y: cell.y - 1 } },
    { side: 'south' as const, distance: 1 - inCell.y, beyond: { x: cell.x, y: cell.y + 1 } },
    { side: 'west' as const, distance: inCell.x, beyond: { x: cell.x - 1, y: cell.y } },
    { side: 'east' as const, distance: 1 - inCell.x, beyond: { x: cell.x + 1, y: cell.y } },
  ].sort((a, b) => a.distance - b.distance)
  const opposite: Record<Side, Side> = {
    north: 'south',
    south: 'north',
    west: 'east',
    east: 'west',
  }

  for (const { side, distance, beyond } of sides) {
    if (distance > WALL_REACH) break
    // A wall is where a room has the cell on one side of the line but not the one on the other.
    const inside = rooms.findLast((room) => contains(room, cell) && !contains(room, beyond))
    const outside = rooms.findLast((room) => contains(room, beyond) && !contains(room, cell))
    const room = inside ?? outside
    if (!room) continue
    const wall = inside ? side : opposite[side]
    const within = inside ? cell : beyond
    const offset = wall === 'north' || wall === 'south' ? within.x - room.x : within.y - room.y
    return { roomId: room.id, side: wall, offset, edge: doorEdge(room, wall, offset) }
  }
  return undefined
}

export function sameEdge(a: Edge, b: Edge): boolean {
  return a.x === b.x && a.y === b.y && a.vertical === b.vertical
}

/** The door within `reach` cells of a position, if any. */
export function doorAt(doors: FloorDoor[], position: Point, reach: number): FloorDoor | undefined {
  return doors.findLast(({ edge }) => {
    const along = edge.vertical ? position.y - edge.y : position.x - edge.x
    const across = edge.vertical ? position.x - edge.x : position.y - edge.y
    return along >= 0 && along <= 1 && Math.abs(across) <= reach
  })
}

export function stairsAt(stairs: FloorStairs[], position: Point): FloorStairs | undefined {
  const cell = cellAt(position)
  return stairs.findLast((candidate) => candidate.cell.x === cell.x && candidate.cell.y === cell.y)
}

export function hallwayAt(hallways: FloorHallway[], position: Point): FloorHallway | undefined {
  const cell = cellAt(position)
  return hallways.findLast((hallway) => hallway.legs.some((leg) => contains(leg, cell)))
}

/** The topmost thing at a position. What is painted on top is found first. */
export function itemAt(plan: FloorPlan, position: Point, reach: number): PlanSelection | undefined {
  const door = doorAt(plan.doors, position, reach)
  if (door) return { kind: 'door', id: door.id }
  const stairs = stairsAt(plan.stairs, position)
  if (stairs) return { kind: 'stairs', id: stairs.id }
  // Inside a room a hallway cannot be seen, so there the room is meant.
  const room = roomAt(plan.rooms, position)
  if (room) return { kind: 'room', id: room.id }
  const hallway = hallwayAt(plan.hallways, position)
  if (hallway) return { kind: 'hallway', id: hallway.id }
  return undefined
}

/** Which walls of a room are being dragged: -1 the left/top one, 1 the right/bottom one. */
export type ResizeHandle = { x: -1 | 0 | 1; y: -1 | 0 | 1 }

/** The wall or corner of a room within `reach` cells of a position, if any. */
export function resizeHandleAt(
  room: CellRect,
  position: Point,
  reach: number,
): ResizeHandle | undefined {
  const right = room.x + room.width
  const bottom = room.y + room.height
  const near = (a: number, b: number) => Math.abs(a - b) <= reach
  if (
    position.x < room.x - reach ||
    position.x > right + reach ||
    position.y < room.y - reach ||
    position.y > bottom + reach
  ) {
    return undefined
  }
  // On a room too small to tell its walls apart, the nearer one wins.
  const pick = (low: number, high: number, at: number): -1 | 0 | 1 => {
    if (near(at, low) && near(at, high)) return at - low < high - at ? -1 : 1
    return near(at, low) ? -1 : near(at, high) ? 1 : 0
  }
  const handle = { x: pick(room.x, right, position.x), y: pick(room.y, bottom, position.y) }
  return handle.x === 0 && handle.y === 0 ? undefined : handle
}

/** Moves the dragged walls of a room by whole cells. A room never gets smaller than one cell. */
export function resizeRect(rect: CellRect, handle: ResizeHandle, by: Cell): CellRect {
  const span = (start: number, size: number, side: -1 | 0 | 1, delta: number) => {
    if (side === 1) return { start, size: Math.max(1, size + delta) }
    if (side === -1) {
      const moved = Math.min(start + delta, start + size - 1)
      return { start: moved, size: start + size - moved }
    }
    return { start, size }
  }
  const horizontal = span(rect.x, rect.width, handle.x, by.x)
  const vertical = span(rect.y, rect.height, handle.y, by.y)
  return { x: horizontal.start, y: vertical.start, width: horizontal.size, height: vertical.size }
}

/** The smallest rectangle of cells around everything on a floor; null for an empty floor. */
export function boundsOf(plan: FloorPlan): CellRect | null {
  const rects: CellRect[] = [
    ...plan.rooms,
    ...plan.hallways.flatMap((hallway) => hallway.legs),
    ...plan.stairs.map((stairs) => ({ ...stairs.cell, width: 1, height: 1 })),
  ]
  if (rects.length === 0) return null
  const left = Math.min(...rects.map((rect) => rect.x))
  const top = Math.min(...rects.map((rect) => rect.y))
  const right = Math.max(...rects.map((rect) => rect.x + rect.width))
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/** The floors of a map that have rooms on them, with how many. */
export function roomsPerFloor(plan: Plan): Map<number, number> {
  const counts = new Map<number, number>()
  for (const room of plan.rooms) counts.set(room.floor, (counts.get(room.floor) ?? 0) + 1)
  return counts
}
