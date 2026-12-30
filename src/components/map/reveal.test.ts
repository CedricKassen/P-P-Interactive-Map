import { expect, test } from 'vitest'
import { GRID_SIZE } from '../../db/placements'
import type { Plan } from './plan'
import { revealedTokens } from './reveal'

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
 * An L-shaped room (`a` and `b` overlap), a room `c` that touches it wall to
 * wall, a room `d` further off that a hallway leads to, and a room upstairs.
 */
const plan: Plan = {
  rooms: [
    room('a', 0, 0, 3, 2),
    room('b', 2, 0, 2, 5),
    room('c', 4, 0, 2, 2),
    room('d', 10, 0, 2, 2),
    room('up', 0, 0, 3, 2, 1),
  ],
  doors: [],
  hallways: [
    { id: 'h', roomId: 'c', x: 1, y: 0, toRoomId: 'd', toX: 0, toY: 0, horizontalFirst: true },
  ],
  stairs: [],
}

/** A token in the middle of a cell. */
const token = (id: string, kind: 'player' | 'enemy' | 'item', x: number, y: number, floor = 0) => ({
  id,
  kind,
  x: (x + 0.5) * GRID_SIZE,
  y: (y + 0.5) * GRID_SIZE,
  floor,
})

const seen = (...tokens: ReturnType<typeof token>[]) =>
  revealedTokens(plan, tokens).map(({ id }) => id)

test('enemies stay hidden until a player stands in their room', () => {
  const goblin = token('goblin', 'enemy', 0, 0)
  expect(seen(goblin)).toEqual([])
  expect(seen(goblin, token('aria', 'player', 10, 0))).toEqual(['aria'])
  expect(seen(goblin, token('aria', 'player', 1, 1))).toEqual(['goblin', 'aria'])
})

test('overlapping rooms are one room, rooms that only touch are not', () => {
  const aria = token('aria', 'player', 0, 0)
  expect(seen(aria, token('around the corner', 'enemy', 3, 4))).toHaveLength(2)
  expect(seen(aria, token('next door', 'enemy', 4, 0))).toEqual(['aria'])
})

test('a hallway is a space of its own outside of the rooms it joins', () => {
  const lurker = token('lurker', 'enemy', 7, 0)
  expect(seen(lurker, token('aria', 'player', 5, 0))).toEqual(['aria'])
  expect(seen(lurker, token('aria', 'player', 8, 0))).toEqual(['lurker', 'aria'])
})

test('the open ground around the rooms is one space', () => {
  const wolf = token('wolf', 'enemy', 20, 20)
  expect(seen(wolf, token('aria', 'player', 0, 0))).toEqual(['aria'])
  expect(seen(wolf, token('aria', 'player', -5, 9))).toEqual(['wolf', 'aria'])
})

test('a player on another floor reveals nothing', () => {
  const goblin = token('goblin', 'enemy', 1, 1)
  expect(seen(goblin, token('aria', 'player', 1, 1, 1))).toEqual(['aria'])
})

test('items stay hidden like enemies, wherever they lie', () => {
  const chest = token('chest', 'item', 0, 0)
  const outside = token('cart', 'item', 20, 20)
  expect(seen(chest, outside)).toEqual([])
  expect(seen(chest, outside, token('aria', 'player', 1, 1))).toEqual(['chest', 'aria'])
  expect(seen(chest, outside, token('aria', 'player', 30, 5))).toEqual(['cart', 'aria'])
})
