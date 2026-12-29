import { expect, test } from 'vitest'
import { resolveFloor, type Plan, type PlanRoom } from './plan'
import { doorInWall, hallwayBetween, roomAround, stairsInRoom } from './planActions'

const room = (id: string, x: number, y: number, width: number, height: number): PlanRoom => ({
  id,
  floor: 0,
  number: 1,
  x,
  y,
  width,
  height,
})

const a = room('a', 0, 0, 3, 2)
const plan = (extra: Partial<Plan> = {}) =>
  resolveFloor({ rooms: [a], doors: [], hallways: [], stairs: [], ...extra }, 0)

test('a new room is put around a position, on whole cells', () => {
  expect(roomAround({ x: 8.2, y: 6.9 }, 2)).toEqual({
    type: 'createRoom',
    floor: 2,
    rect: { x: 7, y: 5, width: 3, height: 3 },
  })
})

test('a door goes to the middle of its wall, then to the free cell nearest to it', () => {
  expect(doorInWall(a, 'north', plan())).toMatchObject({ side: 'north', offset: 1 })
  const door = (offset: number) => ({
    id: `d${offset}`,
    roomId: 'a',
    side: 'north' as const,
    offset,
  })
  expect(doorInWall(a, 'north', plan({ doors: [door(1)] }))).toMatchObject({ offset: 0 })
  expect(doorInWall(a, 'north', plan({ doors: [door(1), door(0)] }))).toMatchObject({ offset: 2 })
  expect(doorInWall(a, 'north', plan({ doors: [door(0), door(1), door(2)] }))).toBeNull()
  // The other walls are not affected by a full one.
  expect(doorInWall(a, 'west', plan({ doors: [door(0), door(1), door(2)] }))).toMatchObject({
    side: 'west',
    offset: 0,
  })
})

test('stairs go to a cell without stairs, nearest the middle of the room', () => {
  expect(stairsInRoom(a, true, plan())).toMatchObject({ x: 1, y: 0, direction: 'up' })
  const stairs = [{ id: 's', roomId: 'a', x: 1, y: 0, direction: 'up' as const }]
  expect(stairsInRoom(a, false, plan({ stairs }))).toMatchObject({ x: 0, y: 0, direction: 'down' })

  const single = room('one', 9, 9, 1, 1)
  const full = resolveFloor(
    {
      rooms: [single],
      doors: [],
      hallways: [],
      stairs: [{ id: 's', roomId: 'one', x: 0, y: 0, direction: 'up' }],
    },
    0,
  )
  expect(stairsInRoom(single, true, full)).toBeNull()
})

test('a hallway leaves each room through the wall that faces the other', () => {
  // To the right and level: straight across.
  expect(hallwayBetween(a, room('b', 6, 0, 2, 4))).toMatchObject({
    x: 2,
    y: 0,
    toX: 0,
    toY: 0,
    horizontalFirst: true,
  })
  // Straight below: down a column they share.
  expect(hallwayBetween(a, room('b', 1, 5, 4, 2))).toMatchObject({
    x: 1,
    y: 1,
    toX: 0,
    toY: 0,
    horizontalFirst: false,
  })
  // Up and to the left, further up than left: leaves through the top.
  expect(hallwayBetween(room('c', 10, 10, 2, 2), room('d', 6, 0, 2, 2))).toMatchObject({
    x: 0,
    y: 0,
    toX: 1,
    toY: 1,
    horizontalFirst: false,
  })
})
