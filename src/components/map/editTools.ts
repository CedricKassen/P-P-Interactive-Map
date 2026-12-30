import type { Cell, CellRect, PlanEdit } from '../../db/plan'
import type { Point } from '../../db/placements'
import {
  cellAt,
  contains,
  doorSpotAt,
  hallwayLegs,
  itemAt,
  rectBetween,
  resizeHandleAt,
  resizeRect,
  roomAt,
  sameEdge,
  sameRect,
  stairsAt,
  type Edge,
  type FloorPlan,
  type PlanRoom,
  type PlanSelection,
  type ResizeHandle,
} from './plan'

/**
 * What the pointer does to the floor plan in edit mode, as plain functions of
 * where the pointer is: no events, no painting, no storage. Positions are in
 * cells (see `plan.ts`).
 */

/** `note` and `actor` do nothing to the floor plan: what they do is up to the canvas and the panel beside it. */
export const TOOLS = [
  'select',
  'room',
  'door',
  'hallway',
  'stairsUp',
  'stairsDown',
  'note',
  'actor',
] as const

export type Tool = (typeof TOOLS)[number]

/** The tools that only add something new to the floor plan. The others work on what is there. */
export const DRAWING_TOOLS: readonly Tool[] = ['room', 'door', 'hallway', 'stairsUp', 'stairsDown']

export type EditContext = {
  floor: number
  /** What is on that floor right now. */
  plan: FloorPlan
  selection: PlanSelection | null
  /** How far, in cells, the pointer may be from something thin (a wall, a door) to still hit it. */
  reach: number
}

/** A gesture in progress, from pointer down to pointer up. */
export type EditGesture =
  | { type: 'drawRoom'; from: Point; at: Point }
  | { type: 'moveRoom'; id: string; origin: CellRect; grabbed: Point; rect: CellRect }
  | {
      type: 'resizeRoom'
      id: string
      origin: CellRect
      grabbed: Point
      handle: ResizeHandle
      rect: CellRect
    }
  | {
      type: 'drawHallway'
      room: PlanRoom
      from: Cell
      at: Point
      /** Decided by the wall through which the pointer leaves the room; null while still inside. */
      horizontalFirst: boolean | null
    }
  /** Doors and stairs go where the pointer is let go, so a touch can be corrected before lifting. */
  | { type: 'place'; at: Point }

/** What a gesture would create if it ended now. Painted as a preview. */
export type PlanDraft = { valid: boolean } & (
  | { type: 'room'; rect: CellRect }
  | { type: 'hallway'; legs: CellRect[] }
  | { type: 'door'; edge: Edge }
  | { type: 'stairs'; cell: Cell; up: boolean }
)

type Begun = {
  /** Null if the tool has nothing to do at this position; the drag then pans the map. */
  gesture: EditGesture | null
  /** Set if the pointer going down changes what is selected. */
  selection?: PlanSelection | null
}

export function beginGesture(tool: Tool, context: EditContext, at: Point): Begun {
  const { plan, selection, reach } = context
  switch (tool) {
    case 'select': {
      // The walls of the selected room are grabbed before anything else near them.
      const selected =
        selection?.kind === 'room' && plan.rooms.find((room) => room.id === selection.id)
      const handle = selected && resizeHandleAt(selected, at, reach)
      if (selected && handle) {
        const origin = toRect(selected)
        return {
          gesture: {
            type: 'resizeRoom',
            id: selected.id,
            origin,
            grabbed: at,
            handle,
            rect: origin,
          },
        }
      }

      const item = itemAt(plan, at, reach)
      const room = item?.kind === 'room' && plan.rooms.find((candidate) => candidate.id === item.id)
      if (!room) return { gesture: null, selection: item ?? null }
      const origin = toRect(room)
      return {
        gesture: { type: 'moveRoom', id: room.id, origin, grabbed: at, rect: origin },
        selection: item,
      }
    }
    case 'room':
      return { gesture: { type: 'drawRoom', from: at, at }, selection: null }
    case 'hallway': {
      const room = roomAt(plan.rooms, at)
      return {
        gesture: room
          ? { type: 'drawHallway', room, from: cellAt(at), at, horizontalFirst: null }
          : null,
        selection: null,
      }
    }
    default:
      return { gesture: { type: 'place', at }, selection: null }
  }
}

export function moveGesture(gesture: EditGesture, at: Point): EditGesture {
  switch (gesture.type) {
    case 'drawRoom':
    case 'place':
      return { ...gesture, at }
    case 'moveRoom': {
      const by = cellsBetween(gesture.grabbed, at)
      const rect = { ...gesture.origin, x: gesture.origin.x + by.x, y: gesture.origin.y + by.y }
      return { ...gesture, rect }
    }
    case 'resizeRoom': {
      const by = cellsBetween(gesture.grabbed, at)
      return { ...gesture, rect: resizeRect(gesture.origin, gesture.handle, by) }
    }
    case 'drawHallway': {
      const { room } = gesture
      const cell = cellAt(at)
      // Back inside the room, the choice of wall is open again.
      if (contains(room, cell)) return { ...gesture, at, horizontalFirst: null }
      if (gesture.horizontalFirst !== null) return { ...gesture, at }
      const besideRoom = cell.y >= room.y && cell.y < room.y + room.height
      return { ...gesture, at, horizontalFirst: besideRoom }
    }
  }
}

/** The preview of a gesture or, with none in progress, of what a click at `hover` would place. */
export function draftOf(
  tool: Tool,
  context: EditContext,
  gesture: EditGesture | null,
  hover: Point | null,
): PlanDraft | null {
  const { plan } = context
  if (gesture?.type === 'drawRoom') {
    return {
      type: 'room',
      rect: rectBetween(cellAt(gesture.from), cellAt(gesture.at)),
      valid: true,
    }
  }
  if (gesture?.type === 'drawHallway') {
    const end = hallwayEnd(gesture, plan)
    if (!end) return null
    const legs = hallwayLegs(gesture.from, end.cell, gesture.horizontalFirst ?? true)
    return { type: 'hallway', legs, valid: !!end.room }
  }
  if (gesture && gesture.type !== 'place') return null

  const at = gesture?.at ?? hover
  if (!at) return null
  if (tool === 'door') {
    const spot = doorSpotAt(plan.rooms, at)
    if (!spot) return null
    const taken = plan.doors.some((door) => sameEdge(door.edge, spot.edge))
    return { type: 'door', edge: spot.edge, valid: !taken }
  }
  if (tool === 'stairsUp' || tool === 'stairsDown') {
    if (!roomAt(plan.rooms, at)) return null
    return {
      type: 'stairs',
      cell: cellAt(at),
      up: tool === 'stairsUp',
      valid: !stairsAt(plan.stairs, at),
    }
  }
  return null
}

/** The change a gesture makes when the pointer is let go, if any. */
export function endGesture(
  tool: Tool,
  context: EditContext,
  gesture: EditGesture,
): PlanEdit | null {
  const { plan, floor, reach } = context
  switch (gesture.type) {
    case 'drawRoom': {
      // A click without a drag is not a room: stray clicks would litter the map.
      const dragged = Math.hypot(gesture.at.x - gesture.from.x, gesture.at.y - gesture.from.y)
      if (dragged < reach / 2) return null
      return {
        type: 'createRoom',
        floor,
        rect: rectBetween(cellAt(gesture.from), cellAt(gesture.at)),
      }
    }
    case 'moveRoom':
    case 'resizeRoom':
      return sameRect(gesture.rect, gesture.origin)
        ? null
        : { type: 'setRoomRect', id: gesture.id, rect: gesture.rect }
    case 'drawHallway': {
      const { room, from } = gesture
      const end = hallwayEnd(gesture, plan)
      if (!end?.room) return null
      return {
        type: 'createHallway',
        roomId: room.id,
        x: from.x - room.x,
        y: from.y - room.y,
        toRoomId: end.room.id,
        toX: end.cell.x - end.room.x,
        toY: end.cell.y - end.room.y,
        horizontalFirst: gesture.horizontalFirst ?? true,
      }
    }
    case 'place': {
      if (!draftOf(tool, context, gesture, null)?.valid) return null
      if (tool === 'door') {
        const { roomId, side, offset } = doorSpotAt(plan.rooms, gesture.at)!
        return { type: 'createDoor', roomId, side, offset }
      }
      const room = roomAt(plan.rooms, gesture.at)!
      const cell = cellAt(gesture.at)
      return {
        type: 'createStairs',
        roomId: room.id,
        x: cell.x - room.x,
        y: cell.y - room.y,
        direction: tool === 'stairsUp' ? 'up' : 'down',
      }
    }
  }
}

/** Where a hallway being drawn ends, and in which other room, if it has left its own. */
function hallwayEnd(gesture: EditGesture & { type: 'drawHallway' }, plan: FloorPlan) {
  const cell = cellAt(gesture.at)
  if (contains(gesture.room, cell)) return null
  const room = roomAt(plan.rooms, gesture.at)
  return { cell, room: room && room.id !== gesture.room.id ? room : undefined }
}

function toRect({ x, y, width, height }: CellRect): CellRect {
  return { x, y, width, height }
}

/** How many whole cells the pointer has moved. */
function cellsBetween(from: Point, to: Point): Cell {
  return { x: Math.round(to.x - from.x), y: Math.round(to.y - from.y) }
}
