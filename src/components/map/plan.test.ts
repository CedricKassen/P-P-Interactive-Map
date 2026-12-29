import { expect, test } from 'vitest'
import {
  doorSpotAt,
  itemAt,
  resizeHandleAt,
  resizeRect,
  resolveFloor,
  type Plan,
  type PlanRoom,
} from './plan'

let numbered = 0
const room = (id: string, x: number, y: number, width: number, height: number, floor = 0) => ({
  id,
  floor,
  number: ++numbered,
  x,
  y,
  width,
  height,
})

/** Two rooms side by side with a gap, and one on the floor above. */
const plan: Plan = {
  rooms: [room('a', 0, 0, 3, 2), room('b', 6, 0, 2, 4), room('up', 0, 0, 2, 2, 1)],
  doors: [
    { id: 'north', roomId: 'a', side: 'north', offset: 1 },
    { id: 'east', roomId: 'a', side: 'east', offset: 9 },
    { id: 'orphan', roomId: 'gone', side: 'west', offset: 0 },
  ],
  hallways: [
    { id: 'h', roomId: 'a', x: 2, y: 1, toRoomId: 'b', toX: 0, toY: 3, horizontalFirst: true },
  ],
  stairs: [{ id: 's', roomId: 'a', x: 1, y: 1, direction: 'up' }],
}

test('doors sit on their wall, and stay on it when the wall has become shorter', () => {
  expect(resolveFloor(plan, 0).doors).toEqual([
    { id: 'north', roomId: 'a', edge: { x: 1, y: 0, vertical: false } },
    // Offset 9 on a wall two cells long: shown at its last cell.
    { id: 'east', roomId: 'a', edge: { x: 3, y: 1, vertical: true } },
  ])
})

test('a hallway runs between its two rooms with one corner', () => {
  expect(resolveFloor(plan, 0).hallways).toEqual([
    {
      id: 'h',
      legs: [
        { x: 2, y: 1, width: 5, height: 1 },
        { x: 6, y: 1, width: 1, height: 3 },
      ],
    },
  ])

  const turned = { ...plan, hallways: [{ ...plan.hallways[0]!, horizontalFirst: false }] }
  expect(resolveFloor(turned, 0).hallways[0]!.legs).toEqual([
    { x: 2, y: 1, width: 1, height: 3 },
    { x: 2, y: 3, width: 5, height: 1 },
  ])
})

test('connections follow their room when it moves', () => {
  const moved = {
    ...plan,
    rooms: plan.rooms.map((r) => (r.id === 'a' ? { ...r, x: 10, y: 5 } : r)),
  }
  const floor = resolveFloor(moved, 0)

  expect(floor.doors[0]!.edge).toEqual({ x: 11, y: 5, vertical: false })
  expect(floor.stairs[0]!.cell).toEqual({ x: 11, y: 6 })
  expect(floor.hallways[0]!.legs[0]).toEqual({ x: 6, y: 6, width: 7, height: 1 })
})

test('stairs show on both floors they join, leading the other way on the far one', () => {
  expect(resolveFloor(plan, 0).stairs).toEqual([{ id: 's', cell: { x: 1, y: 1 }, up: true }])
  expect(resolveFloor(plan, 1).stairs).toEqual([{ id: 's', cell: { x: 1, y: 1 }, up: false }])
  expect(resolveFloor(plan, 2).stairs).toEqual([])
  expect(resolveFloor(plan, -1).stairs).toEqual([])
  // Nothing else of floor 0 shows up there.
  expect(resolveFloor(plan, 1)).toMatchObject({ rooms: [{ id: 'up' }], doors: [], hallways: [] })
})

test('a door goes into the nearest wall, of the room the pointer is in', () => {
  const rooms: PlanRoom[] = [room('a', 0, 0, 3, 2), room('b', 3, 0, 2, 2)]

  expect(doorSpotAt(rooms, { x: 1.5, y: 0.1 })).toMatchObject({
    roomId: 'a',
    side: 'north',
    offset: 1,
  })
  // From just outside, the wall still belongs to the room behind it.
  expect(doorSpotAt(rooms, { x: 1.5, y: -0.1 })).toMatchObject({ roomId: 'a', side: 'north' })
  // On the wall the two rooms share, each side of it is that side's room.
  expect(doorSpotAt(rooms, { x: 2.9, y: 1.5 })).toMatchObject({
    roomId: 'a',
    side: 'east',
    offset: 1,
  })
  expect(doorSpotAt(rooms, { x: 3.1, y: 1.5 })).toMatchObject({
    roomId: 'b',
    side: 'west',
    offset: 1,
  })
  expect(doorSpotAt(rooms, { x: 2.9, y: 1.5 })!.edge).toEqual(
    doorSpotAt(rooms, { x: 3.1, y: 1.5 })!.edge,
  )
  // The middle of a room is no wall, and neither is the open grid.
  expect(doorSpotAt(rooms, { x: 1.5, y: 1 })).toBeUndefined()
  expect(doorSpotAt(rooms, { x: 9.5, y: 9.1 })).toBeUndefined()
})

test('what is painted on top is hit first', () => {
  const floor = resolveFloor(plan, 0)
  const hit = (x: number, y: number) => itemAt(floor, { x, y }, 0.1)

  expect(hit(1.5, 0.05)).toEqual({ kind: 'door', id: 'north' })
  expect(hit(1.5, 1.5)).toEqual({ kind: 'stairs', id: 's' })
  expect(hit(0.5, 0.5)).toEqual({ kind: 'room', id: 'a' })
  // The hallway starts inside room a, where it cannot be seen.
  expect(hit(2.5, 1.5)).toEqual({ kind: 'room', id: 'a' })
  expect(hit(4.5, 1.5)).toEqual({ kind: 'hallway', id: 'h' })
  expect(hit(4.5, 3.5)).toBeUndefined()
})

test('walls are dragged in whole cells and a room keeps at least one cell', () => {
  const rect = { x: 2, y: 2, width: 3, height: 2 }

  expect(resizeHandleAt(rect, { x: 5.05, y: 3 }, 0.1)).toEqual({ x: 1, y: 0 })
  expect(resizeHandleAt(rect, { x: 2, y: 4 }, 0.1)).toEqual({ x: -1, y: 1 })
  expect(resizeHandleAt(rect, { x: 3, y: 3 }, 0.1)).toBeUndefined()
  expect(resizeHandleAt(rect, { x: 5.05, y: 7 }, 0.1)).toBeUndefined()

  expect(resizeRect(rect, { x: 1, y: 0 }, { x: 2, y: 5 })).toEqual({ ...rect, width: 5 })
  expect(resizeRect(rect, { x: -1, y: -1 }, { x: -1, y: 1 })).toEqual({
    x: 1,
    y: 3,
    width: 4,
    height: 1,
  })
  // Dragged past the opposite wall: it stops one cell short of it.
  expect(resizeRect(rect, { x: -1, y: 0 }, { x: 9, y: 0 })).toEqual({ ...rect, x: 4, width: 1 })
  expect(resizeRect(rect, { x: 0, y: 1 }, { x: 0, y: -9 })).toEqual({ ...rect, height: 1 })
})
