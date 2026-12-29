import type { Cell, CellRect } from '../../db/plan'
import { GRID_SIZE, type Point } from '../../db/placements'
import { cellAt, contains, mapToCells, resolveFloor, type FloorPlan, type Plan } from './plan'

/**
 * Where the players can go. Most maps are the inside of something: there a
 * player stays within the rooms, the hallways and the stairs of its floor.
 * Only a floor with a way out, or one without rooms, has an outside to stand in.
 */

/** Everything on a floor that can be stood in. */
function spaces(plan: FloorPlan): CellRect[] {
  return [
    ...plan.rooms,
    ...plan.hallways.flatMap((hallway) => hallway.legs),
    // Stairs also show on the floor they lead to, where there may be no room around them.
    ...plan.stairs.map((stairs) => ({ ...stairs.cell, width: 1, height: 1 })),
  ]
}

/**
 * Whether the players can leave the rooms of a floor: it has none, or one of
 * its doors leads outside, that is, has nothing to stand in on one of its sides.
 */
export function isOpen(plan: FloorPlan): boolean {
  if (plan.rooms.length === 0) return true
  const inside = spaces(plan)
  const covered = (cell: Cell) => inside.some((rect) => contains(rect, cell))
  return plan.doors.some(({ edge }) => {
    const beyond = edge.vertical ? { x: edge.x - 1, y: edge.y } : { x: edge.x, y: edge.y - 1 }
    return !covered(edge) || !covered(beyond)
  })
}

/** How far inside a wall, in cells, a position pushed back from beyond it ends up. */
const INSIDE_WALL = 0.01

/**
 * Where a player ends up that is put at a map position: there, or on a floor
 * that cannot be left, at the nearest place inside.
 */
export function confineTo(plan: FloorPlan, position: Point): Point {
  if (isOpen(plan)) return position
  const at = mapToCells(position)
  const cell = cellAt(at)
  const inside = spaces(plan)
  if (inside.some((rect) => contains(rect, cell))) return position

  const within = (value: number, start: number, size: number) =>
    Math.min(Math.max(value, start), start + size - INSIDE_WALL)
  let nearest = position
  let distance = Infinity
  for (const rect of inside) {
    const x = within(at.x, rect.x, rect.width)
    const y = within(at.y, rect.y, rect.height)
    const away = Math.hypot(x - at.x, y - at.y)
    if (away < distance) {
      distance = away
      nearest = { x: x * GRID_SIZE, y: y * GRID_SIZE }
    }
  }
  return nearest
}

/** The same for a position on any floor of a map. */
export function confine(plan: Plan, floor: number, position: Point): Point {
  return confineTo(resolveFloor(plan, floor), position)
}
