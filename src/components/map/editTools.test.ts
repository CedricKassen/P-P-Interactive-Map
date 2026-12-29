import { expect, test } from 'vitest'
import type { Point } from '../../db/placements'
import {
  beginGesture,
  draftOf,
  endGesture,
  moveGesture,
  type EditContext,
  type Tool,
} from './editTools'
import { resolveFloor, type Plan } from './plan'

const plan: Plan = {
  rooms: [
    { id: 'a', floor: 0, number: 1, x: 0, y: 0, width: 3, height: 3 },
    { id: 'b', floor: 0, number: 2, x: 6, y: 5, width: 2, height: 2 },
  ],
  doors: [{ id: 'd', roomId: 'a', side: 'north', offset: 0 }],
  hallways: [],
  stairs: [{ id: 's', roomId: 'b', x: 0, y: 0, direction: 'down' }],
}

const context = (selection: EditContext['selection'] = null): EditContext => ({
  floor: 0,
  plan: resolveFloor(plan, 0),
  selection,
  reach: 0.16,
})

/** Presses at the first position, moves through the others and lets go at the last. */
function drag(tool: Tool, path: Point[], selection: EditContext['selection'] = null) {
  const begun = beginGesture(tool, context(selection), path[0]!)
  let gesture = begun.gesture
  for (const at of path.slice(1)) gesture = gesture && moveGesture(gesture, at)
  return {
    selection: begun.selection,
    draft: draftOf(tool, context(selection), gesture, null),
    edit: gesture && endGesture(tool, context(selection), gesture),
  }
}

test('dragging with the room tool makes a room of the cells the drag touched', () => {
  const { edit, draft } = drag('room', [
    { x: 4.2, y: 1.9 },
    { x: 2.5, y: 3.1 },
  ])

  const rect = { x: 2, y: 1, width: 3, height: 3 }
  expect(draft).toEqual({ type: 'room', rect, valid: true })
  expect(edit).toEqual({ type: 'createRoom', floor: 0, rect })
})

test('a drag within one cell makes a room of that cell, a click makes none', () => {
  const within = drag('room', [
    { x: 4.2, y: 4.2 },
    { x: 4.8, y: 4.6 },
  ])
  expect(within.edit).toMatchObject({ rect: { x: 4, y: 4, width: 1, height: 1 } })

  expect(drag('room', [{ x: 4.2, y: 4.2 }]).edit).toBeNull()
  expect(
    drag('room', [
      { x: 4.2, y: 4.2 },
      { x: 4.21, y: 4.2 },
    ]).edit,
  ).toBeNull()
})

test('a hallway leaves through the wall the pointer crossed', () => {
  const throughEastWall = drag('hallway', [
    { x: 2.5, y: 1.5 },
    { x: 3.5, y: 1.5 },
    { x: 6.5, y: 5.5 },
  ])
  expect(throughEastWall.edit).toEqual({
    type: 'createHallway',
    roomId: 'a',
    x: 2,
    y: 1,
    toRoomId: 'b',
    toX: 0,
    toY: 0,
    horizontalFirst: true,
  })

  const throughSouthWall = drag('hallway', [
    { x: 2.5, y: 1.5 },
    { x: 2.5, y: 3.5 },
    { x: 7.5, y: 6.5 },
  ])
  expect(throughSouthWall.edit).toMatchObject({ toX: 1, toY: 1, horizontalFirst: false })
  expect(throughSouthWall.draft).toMatchObject({
    valid: true,
    legs: [
      { x: 2, y: 1, width: 1, height: 6 },
      { x: 2, y: 6, width: 6, height: 1 },
    ],
  })
})

test('a hallway needs a room at both ends', () => {
  const intoTheOpen = drag('hallway', [
    { x: 2.5, y: 1.5 },
    { x: 4.5, y: 1.5 },
  ])
  expect(intoTheOpen.draft).toMatchObject({ type: 'hallway', valid: false })
  expect(intoTheOpen.edit).toBeNull()

  const backIntoItsRoom = drag('hallway', [
    { x: 2.5, y: 1.5 },
    { x: 4.5, y: 1.5 },
    { x: 1.5, y: 1.5 },
  ])
  expect(backIntoItsRoom.edit).toBeNull()

  // Started on the open grid there is no gesture at all, so the drag pans.
  expect(beginGesture('hallway', context(), { x: 4.5, y: 4.5 }).gesture).toBeNull()
})

test('a door goes where the pointer is let go, once per place', () => {
  const placed = drag('door', [
    { x: 9, y: 9 },
    { x: 2.9, y: 1.5 },
  ])
  expect(placed.edit).toEqual({ type: 'createDoor', roomId: 'a', side: 'east', offset: 1 })

  // Where door "d" already is.
  const again = drag('door', [{ x: 0.5, y: 0.1 }])
  expect(again.draft).toMatchObject({ type: 'door', valid: false })
  expect(again.edit).toBeNull()
  expect(drag('door', [{ x: 1.5, y: 1.5 }]).edit).toBeNull()
})

test('stairs go into the cell of a room that was clicked', () => {
  expect(drag('stairsUp', [{ x: 1.5, y: 2.5 }]).edit).toEqual({
    type: 'createStairs',
    roomId: 'a',
    x: 1,
    y: 2,
    direction: 'up',
  })
  expect(drag('stairsDown', [{ x: 7.5, y: 6.5 }]).edit).toMatchObject({
    roomId: 'b',
    direction: 'down',
  })
  // Not on the open grid, and not where stairs "s" already are.
  expect(drag('stairsUp', [{ x: 4.5, y: 4.5 }]).edit).toBeNull()
  expect(drag('stairsUp', [{ x: 6.5, y: 5.5 }]).edit).toBeNull()
})

test('the hover preview shows what a click would place', () => {
  expect(draftOf('door', context(), null, { x: 1.5, y: 2.9 })).toEqual({
    type: 'door',
    edge: { x: 1, y: 3, vertical: false },
    valid: true,
  })
  expect(draftOf('stairsDown', context(), null, { x: 1.5, y: 1.5 })).toEqual({
    type: 'stairs',
    cell: { x: 1, y: 1 },
    up: false,
    valid: true,
  })
  expect(draftOf('room', context(), null, { x: 1.5, y: 1.5 })).toBeNull()
})

test('the select tool selects what is pressed and moves rooms by whole cells', () => {
  const moved = drag('select', [
    { x: 1.5, y: 1.5 },
    { x: 3.9, y: 0.8 },
  ])
  expect(moved.selection).toEqual({ kind: 'room', id: 'a' })
  expect(moved.edit).toEqual({
    type: 'setRoomRect',
    id: 'a',
    rect: { x: 2, y: -1, width: 3, height: 3 },
  })

  // Not far enough to reach the next cell: nothing changes.
  expect(
    drag('select', [
      { x: 1.5, y: 1.5 },
      { x: 1.9, y: 1.5 },
    ]).edit,
  ).toBeNull()
  expect(drag('select', [{ x: 6.5, y: 5.5 }]).selection).toEqual({ kind: 'stairs', id: 's' })
  // The open grid deselects, and with no gesture the drag pans.
  expect(beginGesture('select', context(), { x: 4.5, y: 4.5 })).toEqual({
    gesture: null,
    selection: null,
  })
})

test('the walls of the selected room resize it; those of other rooms do not', () => {
  const path = [
    { x: 3.05, y: 1.5 },
    { x: 5.2, y: 1.5 },
  ]

  expect(drag('select', path, { kind: 'room', id: 'a' }).edit).toEqual({
    type: 'setRoomRect',
    id: 'a',
    rect: { x: 0, y: 0, width: 5, height: 3 },
  })
  expect(drag('select', path).edit).toBeNull()
})
