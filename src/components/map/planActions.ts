import type { Cell, CellRect, PlanEdit } from '../../db/plan'
import type { Point } from '../../db/placements'
import type { Side } from '../../db/schemas/connection'
import { doorEdge, sameEdge, type FloorPlan, type PlanRoom } from './plan'

/**
 * Ways to build a floor plan without pointing at the map: each works out where
 * something goes and returns the same edit a drag or click would have made.
 * For the keyboard, for assistive technology, and for when dragging is fiddly.
 */

const NEW_ROOM_SIZE = 3

/** A room of the default size around a position (in cells), e.g. the middle of the view. */
export function roomAround(center: Point, floor: number): PlanEdit {
  const rect: CellRect = {
    x: Math.round(center.x - NEW_ROOM_SIZE / 2),
    y: Math.round(center.y - NEW_ROOM_SIZE / 2),
    width: NEW_ROOM_SIZE,
    height: NEW_ROOM_SIZE,
  }
  return { type: 'createRoom', floor, rect }
}

/** 0, 1, …, length - 1, starting in the middle and working outwards. */
function fromTheMiddle(length: number): number[] {
  const middle = Math.floor((length - 1) / 2)
  return Array.from({ length }, (_, index) => index).sort(
    (a, b) => Math.abs(a - middle) - Math.abs(b - middle) || a - b,
  )
}

/** A door in a wall of a room, as near its middle as there is no door yet. Null if the wall is full. */
export function doorInWall(room: PlanRoom, side: Side, plan: FloorPlan): PlanEdit | null {
  const length = side === 'north' || side === 'south' ? room.width : room.height
  const offset = fromTheMiddle(length).find((candidate) => {
    const edge = doorEdge(room, side, candidate)
    return !plan.doors.some((door) => sameEdge(door.edge, edge))
  })
  return offset === undefined ? null : { type: 'createDoor', roomId: room.id, side, offset }
}

/** Stairs in a room, on the cell nearest its middle that has none yet. Null if every cell has. */
export function stairsInRoom(room: PlanRoom, up: boolean, plan: FloorPlan): PlanEdit | null {
  const taken = (cell: Cell) =>
    plan.stairs.some((stairs) => stairs.cell.x === cell.x && stairs.cell.y === cell.y)
  for (const y of fromTheMiddle(room.height)) {
    for (const x of fromTheMiddle(room.width)) {
      if (taken({ x: room.x + x, y: room.y + y })) continue
      return { type: 'createStairs', roomId: room.id, x, y, direction: up ? 'up' : 'down' }
    }
  }
  return null
}

/**
 * A hallway between two rooms that leaves each through the wall facing the
 * other, and runs straight where the rooms are level with each other.
 */
export function hallwayBetween(from: PlanRoom, to: PlanRoom): PlanEdit {
  /** Along one axis: where to leave `a` and enter `b`, and the gap between them. */
  const along = (aStart: number, aSize: number, bStart: number, bSize: number) => {
    const aEnd = aStart + aSize
    const bEnd = bStart + bSize
    if (bStart >= aEnd) return { from: aSize - 1, to: 0, gap: bStart - aEnd }
    if (bEnd <= aStart) return { from: 0, to: bSize - 1, gap: aStart - bEnd }
    // Side by side on this axis: a line through the middle of what they share.
    const shared = Math.floor((Math.max(aStart, bStart) + Math.min(aEnd, bEnd) - 1) / 2)
    return { from: shared - aStart, to: shared - bStart, gap: -1 }
  }
  const x = along(from.x, from.width, to.x, to.width)
  const y = along(from.y, from.height, to.y, to.height)
  return {
    type: 'createHallway',
    roomId: from.id,
    x: x.from,
    y: y.from,
    toRoomId: to.id,
    toX: x.to,
    toY: y.to,
    // Leaves through the wall across the wider gap, like a hallway drawn by hand would.
    horizontalFirst: x.gap >= y.gap,
  }
}
