import { expect, test } from 'vitest'
import { confine, isOpen } from './confine'
import { resolveFloor, type Plan } from './plan'

const room = (id: string, x: number, y: number, width: number, height: number, floor = 0) => ({
  id,
  floor,
  number: 1,
  x,
  y,
  width,
  height,
})

/**
 * Two rooms that touch (`a`, `b`), a third that a hallway leads to, stairs up
 * from `a` to a floor that has a room elsewhere, and nothing on floor 2.
 */
const inside: Plan = {
  rooms: [
    room('a', 0, 0, 2, 2),
    room('b', 2, 0, 2, 2),
    room('c', 8, 0, 2, 2),
    room('up', 5, 5, 2, 2, 1),
  ],
  doors: [{ id: 'between', roomId: 'a', side: 'east', offset: 0 }],
  hallways: [
    { id: 'h', roomId: 'b', x: 1, y: 1, toRoomId: 'c', toX: 0, toY: 1, horizontalFirst: true },
  ],
  stairs: [{ id: 's', roomId: 'a', x: 0, y: 1, direction: 'up' }],
}
const withDoor = (door: Plan['doors'][number]): Plan => ({
  ...inside,
  doors: [...inside.doors, door],
})

test('a floor is open with a door that leads outside, or without rooms', () => {
  expect(isOpen(resolveFloor(inside, 0))).toBe(false)
  expect(isOpen(resolveFloor(inside, 1))).toBe(false)
  expect(isOpen(resolveFloor(inside, 2))).toBe(true)
  const front = withDoor({ id: 'front', roomId: 'a', side: 'north', offset: 0 })
  expect(isOpen(resolveFloor(front, 0))).toBe(true)
  // The way out of one floor is not a way out of another.
  expect(isOpen(resolveFloor(front, 1))).toBe(false)
  // A door into a hallway leads no further outside than one into a room.
  const toHallway = withDoor({ id: 'side', roomId: 'c', side: 'west', offset: 1 })
  expect(isOpen(resolveFloor(toHallway, 0))).toBe(false)
})

test('on a closed floor a player stays in the rooms, hallways and stairs', () => {
  // Inside, positions are left alone: in a room, in the hallway, on the stairs upstairs.
  expect(confine(inside, 0, { x: 120, y: 30 })).toEqual({ x: 120, y: 30 })
  expect(confine(inside, 0, { x: 300, y: 75 })).toEqual({ x: 300, y: 75 })
  expect(confine(inside, 1, { x: 25, y: 75 })).toEqual({ x: 25, y: 75 })
  // Outside, the nearest place inside it is: just within the wall that was crossed.
  expect(confine(inside, 0, { x: -40, y: 30 })).toEqual({ x: 0, y: 30 })
  expect(confine(inside, 0, { x: 120, y: 260 })).toEqual({ x: 120, y: 99.5 })
  expect(confine(inside, 0, { x: 300, y: 20 })).toEqual({ x: 300, y: 50 })
  expect(confine(inside, 1, { x: 600, y: 600 })).toEqual({ x: 349.5, y: 349.5 })
})

test('on an open floor a player goes anywhere', () => {
  const front = withDoor({ id: 'front', roomId: 'a', side: 'north', offset: 0 })
  expect(confine(front, 0, { x: -400, y: 900 })).toEqual({ x: -400, y: 900 })
  expect(confine(inside, 2, { x: -400, y: 900 })).toEqual({ x: -400, y: 900 })
})
