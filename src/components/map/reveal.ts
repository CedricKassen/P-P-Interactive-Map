import type { CellRect } from '../../db/plan'
import type { Point } from '../../db/placements'
import type { PlacementKind } from '../../db/schemas/placement'
import { cellAt, contains, mapToCells, resolveFloor, type FloorPlan, type Plan } from './plan'

/**
 * What the players may see of who and what is on a map. The floor plan is no
 * secret, but who waits in a room and what lies there is, until one of the
 * players stands in it too.
 */

const overlap = (a: CellRect, b: CellRect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/**
 * Tells the spaces of a floor apart: the returned function names the space a
 * position (in cells) lies in.
 *
 * - Rooms that overlap are one space, as they are painted (an L-shaped room is
 *   two rooms). Rooms that merely touch have a wall between them and are two.
 * - A hallway is a space of its own where it runs outside of rooms.
 * - Everything else, the open ground around the rooms, is one space as well.
 */
export function spacesOf(plan: FloorPlan): (position: Point) => string {
  // Every room starts as its own space; overlapping ones are merged.
  const spaceOf = new Map(plan.rooms.map((room) => [room.id, room.id]))
  const find = (id: string): string => {
    const parent = spaceOf.get(id)!
    return parent === id ? id : find(parent)
  }
  plan.rooms.forEach((room, index) => {
    for (const other of plan.rooms.slice(0, index)) {
      if (overlap(room, other)) spaceOf.set(find(room.id), find(other.id))
    }
  })

  return (position) => {
    const cell = cellAt(position)
    const room = plan.rooms.findLast((candidate) => contains(candidate, cell))
    if (room) return `room:${find(room.id)}`
    const hallway = plan.hallways.findLast(({ legs }) => legs.some((leg) => contains(leg, cell)))
    return hallway ? `hallway:${hallway.id}` : 'outside'
  }
}

/**
 * The tokens the players may see: their own, and the enemies and items that
 * share a space with one of them. A token stands where its centre is.
 */
export function revealedTokens<T extends Point & { kind: PlacementKind; floor: number }>(
  plan: Plan,
  tokens: T[],
): T[] {
  /** Per floor, the spaces a player stands in. */
  const entered = new Map<number, { spaceAt: (position: Point) => string; spaces: Set<string> }>()
  for (const token of tokens) {
    if (token.kind !== 'player') continue
    let floor = entered.get(token.floor)
    if (!floor) {
      floor = { spaceAt: spacesOf(resolveFloor(plan, token.floor)), spaces: new Set() }
      entered.set(token.floor, floor)
    }
    floor.spaces.add(floor.spaceAt(mapToCells(token)))
  }

  return tokens.filter((token) => {
    if (token.kind === 'player') return true
    const floor = entered.get(token.floor)
    return !!floor && floor.spaces.has(floor.spaceAt(mapToCells(token)))
  })
}
