import { afterEach, beforeEach, expect, test } from 'vitest'
import { createDatabase, type AppDatabase } from './database'
import { createMapHistory, type MapHistory } from './history'
import { addItemToMap, updateItem } from './items'
import {
  movePlacement,
  nudgePlacement,
  placeOnMap,
  placementId,
  removePlacement,
} from './placements'
import { applyPlanEdit, type PlanEdit } from './plan'

let db: AppDatabase
let history: MapHistory

const onMap = { adventureId: 'a1', mapId: 'm1' }
const edit = (change: PlanEdit) => () => applyPlanEdit(db, onMap, change)
const room = (x: number): PlanEdit => ({
  type: 'createRoom',
  floor: 0,
  rect: { x, y: 0, width: 2, height: 2 },
})

beforeEach(async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })
  history = createMapHistory(db, 'm1')
})

afterEach(async () => {
  await db.delete()
})

test('undoes and redoes what was done to a map, the latest first', async () => {
  await history.run('first room', edit(room(0)))
  await history.run('second room', edit(room(5)))
  expect(history.getState().undo.map((entry) => entry.label)).toEqual(['first room', 'second room'])

  expect((await history.undo())?.label).toBe('second room')
  expect((await db.rooms.toArray()).map((r) => r.x)).toEqual([0])
  expect((await history.undo())?.label).toBe('first room')
  expect(await db.rooms.count()).toBe(0)
  expect(await history.undo()).toBeUndefined()

  await history.redo()
  await history.redo()
  expect((await db.rooms.toArray()).map((r) => r.x).sort()).toEqual([0, 5])
  // A redone room is the same room: same id, same number.
  expect((await db.rooms.toArray()).map((r) => r.number).sort()).toEqual([1, 2])
})

test('undoing a deleted room brings its doors and hallways back with it', async () => {
  await history.run('a', edit(room(0)))
  await history.run('b', edit(room(5)))
  const [a, b] = await db.rooms.toCollection().sortBy('number')
  await history.run('door', edit({ type: 'createDoor', roomId: a!.id, side: 'north', offset: 0 }))
  await history.run(
    'hallway',
    edit({
      type: 'createHallway',
      roomId: a!.id,
      x: 1,
      y: 0,
      toRoomId: b!.id,
      toX: 0,
      toY: 0,
      horizontalFirst: true,
    }),
  )

  await history.run('delete', edit({ type: 'delete', kind: 'room', id: a!.id }))
  expect(await db.connections.count()).toBe(0)

  await history.undo()
  expect(await db.rooms.get(a!.id)).toMatchObject({ number: 1, x: 0 })
  expect((await db.connections.toArray()).map((c) => c.kind).sort()).toEqual(['door', 'hallway'])
})

test('steps with the same merge key are undone as one; a new action clears redo', async () => {
  await placeOnMap(db, { ...onMap, kind: 'player', characterId: 'p1', at: { x: 0, y: 0 } })
  const id = placementId('m1', 'p1')
  for (let step = 0; step < 3; step++) {
    await history.run('moved', () => nudgePlacement(db, id, { x: 50, y: 0 }), `nudge:${id}`)
  }
  await history.run('dragged', () => movePlacement(db, id, { x: 400, y: 10 }))
  expect(history.getState().undo).toHaveLength(2)

  await history.undo()
  expect(await db.placements.get(id)).toMatchObject({ x: 150, y: 0 })
  await history.undo()
  expect(await db.placements.get(id)).toMatchObject({ x: 0, y: 0 })
  expect(history.getState().redo).toHaveLength(2)

  await history.run('moved', () => nudgePlacement(db, id, { x: 0, y: 50 }))
  expect(history.getState().redo).toHaveLength(0)
})

test('an action that changes nothing leaves no trace, and other maps are left alone', async () => {
  await applyPlanEdit(db, { adventureId: 'a1', mapId: 'm2' }, room(0))
  await history.run('nothing', async () => {})
  expect(history.getState().undo).toHaveLength(0)

  // What happens on another map meanwhile is not this map's to undo.
  await history.run('room', async () => {
    await applyPlanEdit(db, onMap, room(3))
    await applyPlanEdit(db, { adventureId: 'a1', mapId: 'm2' }, room(9))
  })
  await history.undo()
  expect((await db.rooms.toArray()).map((r) => [r.mapId, r.x]).sort()).toEqual([
    ['m2', 0],
    ['m2', 9],
  ])
})

test('actions asked for at once run in order, each undoable by itself', async () => {
  const done = [
    history.run('one', edit(room(0))),
    history.run('two', edit(room(5))),
    history.run('three', edit(room(10))),
  ]
  await Promise.all(done)
  expect(history.getState().undo.map((entry) => entry.label)).toEqual(['one', 'two', 'three'])
  await history.undo()
  expect((await db.rooms.toArray()).map((r) => r.x).sort((a, b) => a - b)).toEqual([0, 5])
})

test('an item comes and goes with its placement, and undo brings both back as they were', async () => {
  const chest = placementId('m1', 'i1')
  await history.run('placed', () =>
    addItemToMap(db, { id: 'i1', ...onMap, name: 'Chest', at: { x: 10, y: 20 }, floor: 1 }),
  )
  await history.run('renamed', () => updateItem(db, 'i1', { name: 'Open chest' }))
  expect(await db.placements.get(chest)).toMatchObject({ kind: 'item', x: 10, y: 20, floor: 1 })

  // Taken off the map, the item is gone: it exists there only.
  await history.run('removed', () => removePlacement(db, chest))
  expect(await db.items.count()).toBe(0)
  expect(await db.placements.count()).toBe(0)

  await history.undo()
  expect(await db.items.get('i1')).toMatchObject({ name: 'Open chest', mapId: 'm1' })
  expect(await db.placements.get(chest)).toMatchObject({ characterId: 'i1', x: 10, y: 20 })
  await history.undo()
  expect(await db.items.get('i1')).toMatchObject({ name: 'Chest' })
  await history.undo()
  expect(await db.items.count()).toBe(0)
  expect(await db.placements.count()).toBe(0)
})
