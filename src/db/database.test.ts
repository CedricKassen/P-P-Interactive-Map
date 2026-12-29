import { afterEach, beforeEach, expect, test } from 'vitest'
import { deleteAdventure } from './adventures'
import { deleteCatalogueEntry } from './catalogue'
import { createDatabase, type AppDatabase } from './database'
import { addEnemyToGroup, addEnemyToNewGroup, deleteEnemy, removeEnemyFromGroup } from './enemies'
import { deleteMap } from './maps'
import { applyPlanEdit, type PlanEdit } from './plan'
import {
  changePlacementFloor,
  movePlacement,
  placeOnMap,
  placementId,
  removeFromMap,
} from './placements'
import { deletePlayer } from './players'

let db: AppDatabase

beforeEach(async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })
})

afterEach(async () => {
  await db.delete()
})

const createdAt = new Date().toISOString()
const hero = { name: 'Hero', color: '#3b82f6' }
const goblin = { name: 'Goblin', color: '#ef4444', typeId: 't1' }

async function ids(table: { toArray(): Promise<{ id: string }[]> }) {
  return (await table.toArray()).map((record) => record.id)
}

const onMap = { adventureId: 'a1', mapId: 'm1' }
const edit = (change: PlanEdit, map = onMap) => applyPlanEdit(db, map, change)

/** Draws a room of 3 × 2 cells on floor 0 and returns its id. */
async function drawRoom(x: number, y: number, map = onMap) {
  await edit({ type: 'createRoom', floor: 0, rect: { x, y, width: 3, height: 2 } }, map)
  const rooms = await db.rooms.where('mapId').equals(map.mapId).toArray()
  return rooms.find((room) => room.x === x && room.y === y)!.id
}

function place(mapId: string, kind: 'player' | 'enemy', characterId: string, adventureId = 'a1') {
  return placeOnMap(db, { adventureId, mapId, kind, characterId, at: { x: 40, y: 60 } })
}

async function groupIdOf(enemyId: string) {
  return (await db.enemies.get(enemyId))?.groupId
}

test('stores adventures and queries the maps of one adventure', async () => {
  await db.adventures.bulkAdd([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  await db.maps.bulkAdd([
    { id: 'm1', adventureId: 'a1', name: 'Wave Echo Cave', createdAt },
    { id: 'm2', adventureId: 'a1', name: 'Phandalin', createdAt },
    { id: 'm3', adventureId: 'a2', name: 'Waterdeep', createdAt },
  ])

  const maps = await db.maps.where('adventureId').equals('a1').sortBy('name')

  expect(maps.map((map) => map.name)).toEqual(['Phandalin', 'Wave Echo Cave'])
})

test('deleting an adventure deletes everything in it but nothing else', async () => {
  await db.adventures.bulkAdd([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  for (const adventureId of ['a1', 'a2']) {
    await db.maps.add({ id: `m-${adventureId}`, adventureId, name: 'Map', createdAt })
    await db.players.add({ id: `p-${adventureId}`, adventureId, ...hero, createdAt })
    await db.enemies.add({ id: `e-${adventureId}`, adventureId, ...goblin, createdAt })
    await addEnemyToNewGroup(db, `e-${adventureId}`)
    await place(`m-${adventureId}`, 'player', `p-${adventureId}`, adventureId)
  }

  await deleteAdventure(db, 'a1')

  expect(await ids(db.adventures)).toEqual(['a2'])
  expect(await ids(db.maps)).toEqual(['m-a2'])
  expect(await ids(db.players)).toEqual(['p-a2'])
  expect(await ids(db.enemies)).toEqual(['e-a2'])
  expect(await ids(db.placements)).toEqual([placementId('m-a2', 'p-a2')])
  const groups = await db.enemyGroups.toArray()
  expect(groups.map((group) => group.adventureId)).toEqual(['a2'])
})

test('enemies join a new group, join an existing group and leave again', async () => {
  await db.enemies.bulkAdd([
    { id: 'e1', adventureId: 'a1', ...goblin, createdAt },
    { id: 'e2', adventureId: 'a1', ...goblin, createdAt },
  ])

  await addEnemyToNewGroup(db, 'e1')
  const [group] = await db.enemyGroups.toArray()
  expect(group?.adventureId).toBe('a1')

  await addEnemyToGroup(db, 'e2', group!.id)
  expect(await groupIdOf('e1')).toBe(group!.id)
  expect(await groupIdOf('e2')).toBe(group!.id)

  await removeEnemyFromGroup(db, 'e1')
  expect(await groupIdOf('e1')).toBeUndefined()
  expect(await db.enemyGroups.count()).toBe(1)
})

test('a group disappears when its last enemy leaves, moves on or is deleted', async () => {
  await db.enemies.bulkAdd([
    { id: 'e1', adventureId: 'a1', ...goblin, createdAt },
    { id: 'e2', adventureId: 'a1', ...goblin, createdAt },
  ])

  await addEnemyToNewGroup(db, 'e1')
  await removeEnemyFromGroup(db, 'e1')
  expect(await db.enemyGroups.count()).toBe(0)

  // Moving the only member to a new group replaces the old group.
  await addEnemyToNewGroup(db, 'e1')
  await addEnemyToNewGroup(db, 'e1')
  expect(await db.enemyGroups.count()).toBe(1)

  await deleteEnemy(db, 'e1')
  expect(await db.enemyGroups.count()).toBe(0)
  expect(await ids(db.enemies)).toEqual(['e2'])
})

test('a catalogue entry cannot be deleted while an enemy uses it', async () => {
  await db.catalogue.bulkAdd([
    { id: 't1', kind: 'enemy', name: 'Goblin', createdAt },
    { id: 'i1', kind: 'item', name: 'Rope', createdAt },
  ])
  await db.enemies.add({ id: 'e1', adventureId: 'a1', ...goblin, createdAt })

  expect(await deleteCatalogueEntry(db, 't1')).toBe(false)
  expect(await deleteCatalogueEntry(db, 'i1')).toBe(true)
  expect(await ids(db.catalogue)).toEqual(['t1'])

  await deleteEnemy(db, 'e1')
  expect(await deleteCatalogueEntry(db, 't1')).toBe(true)
})

test('a character is placed once per map and can be on several maps', async () => {
  await place('m1', 'player', 'p1')
  await place('m1', 'enemy', 'e1')
  await place('m2', 'player', 'p1')
  await movePlacement(db, placementId('m1', 'p1'), { x: 310, y: 120 })
  // Placing again neither duplicates the placement nor resets its position.
  await place('m1', 'player', 'p1')

  const onFirstMap = await db.placements.where('mapId').equals('m1').toArray()
  expect(Object.fromEntries(onFirstMap.map((p) => [p.characterId, { x: p.x, y: p.y }]))).toEqual({
    p1: { x: 310, y: 120 },
    e1: { x: 40, y: 60 },
  })
  expect(await ids(db.placements)).toContain(placementId('m2', 'p1'))

  await removeFromMap(db, 'm1', 'p1')
  expect((await ids(db.placements)).sort()).toEqual(
    [placementId('m1', 'e1'), placementId('m2', 'p1')].sort(),
  )
})

test('deleting a map, a player or an enemy removes the placements involved', async () => {
  await db.maps.bulkAdd([
    { id: 'm1', adventureId: 'a1', name: 'Cave', createdAt },
    { id: 'm2', adventureId: 'a1', name: 'Town', createdAt },
  ])
  await db.players.add({ id: 'p1', adventureId: 'a1', ...hero, createdAt })
  await db.enemies.add({ id: 'e1', adventureId: 'a1', ...goblin, createdAt })
  for (const mapId of ['m1', 'm2']) {
    await place(mapId, 'player', 'p1')
    await place(mapId, 'enemy', 'e1')
  }

  await deleteMap(db, 'm1')
  expect((await ids(db.placements)).sort()).toEqual(
    [placementId('m2', 'p1'), placementId('m2', 'e1')].sort(),
  )

  await deletePlayer(db, 'p1')
  expect(await ids(db.placements)).toEqual([placementId('m2', 'e1')])

  await deleteEnemy(db, 'e1')
  expect(await ids(db.placements)).toEqual([])
})

test('a placement changes floor without changing position', async () => {
  await place('m1', 'player', 'p1')
  const id = placementId('m1', 'p1')
  expect(await db.placements.get(id)).toMatchObject({ floor: 0 })

  await changePlacementFloor(db, id, 1)
  await changePlacementFloor(db, id, -3)

  expect(await db.placements.get(id)).toMatchObject({ floor: -2, x: 40, y: 60 })
})

test('rooms are moved, resized and never get smaller than one cell', async () => {
  const id = await drawRoom(2, 3)

  await edit({ type: 'nudgeRoom', id, by: { x: -1, y: 4 } })
  await edit({ type: 'growRoom', id, by: { x: 2, y: -5 } })
  expect(await db.rooms.get(id)).toMatchObject({ x: 1, y: 7, width: 5, height: 1, floor: 0 })

  await edit({ type: 'setRoomRect', id, rect: { x: 0, y: 0, width: 4, height: 4 } })
  expect(await db.rooms.get(id)).toMatchObject({ x: 0, y: 0, width: 4, height: 4 })
})

test('deleting a room deletes its connections and leaves everything else', async () => {
  const [a, b, c] = [await drawRoom(0, 0), await drawRoom(10, 0), await drawRoom(20, 0)]
  const hallway = { x: 2, y: 0, toX: 0, toY: 0, horizontalFirst: true }
  await edit({ type: 'createDoor', roomId: a, side: 'north', offset: 1 })
  await edit({ type: 'createStairs', roomId: a, x: 0, y: 1, direction: 'up' })
  await edit({ type: 'createHallway', roomId: a, toRoomId: b, ...hallway })
  await edit({ type: 'createHallway', roomId: c, toRoomId: a, ...hallway })
  await edit({ type: 'createHallway', roomId: b, toRoomId: c, ...hallway })
  await edit({ type: 'createDoor', roomId: b, side: 'west', offset: 0 })
  // A token standing in the room is positioned on the map, not in the room.
  await place('m1', 'player', 'p1')

  await edit({ type: 'delete', kind: 'room', id: a })

  expect((await ids(db.rooms)).sort()).toEqual([b, c].sort())
  const left = await db.connections.toArray()
  expect(left.map(({ kind, roomId }) => [kind, roomId]).sort()).toEqual(
    [
      ['hallway', b],
      ['door', b],
    ].sort(),
  )
  expect(await ids(db.placements)).toEqual([placementId('m1', 'p1')])

  await edit({ type: 'delete', kind: 'door', id: left.find(({ kind }) => kind === 'door')!.id })
  expect((await db.connections.toArray()).map(({ kind }) => kind)).toEqual(['hallway'])
})

test('nothing is connected to a room that no longer exists', async () => {
  const a = await drawRoom(0, 0)

  await edit({ type: 'createDoor', roomId: 'gone', side: 'north', offset: 0 })
  await edit({ type: 'createStairs', roomId: 'gone', x: 0, y: 0, direction: 'down' })
  const ends = { x: 0, y: 0, toX: 0, toY: 0, horizontalFirst: false }
  await edit({ type: 'createHallway', roomId: a, toRoomId: 'gone', ...ends })

  expect(await db.connections.count()).toBe(0)
})

test('deleting a map or an adventure deletes what is drawn on its maps', async () => {
  await db.adventures.bulkAdd([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  const maps = [
    { adventureId: 'a1', mapId: 'm1' },
    { adventureId: 'a1', mapId: 'm2' },
    { adventureId: 'a2', mapId: 'm3' },
  ]
  for (const map of maps) {
    await db.maps.add({ id: map.mapId, adventureId: map.adventureId, name: 'Map', createdAt })
    const roomId = await drawRoom(0, 0, map)
    await edit({ type: 'createDoor', roomId, side: 'east', offset: 0 }, map)
  }
  const mapIds = async (table: typeof db.rooms | typeof db.connections) =>
    (await table.toArray()).map((record) => record.mapId).sort()

  await deleteMap(db, 'm1')
  expect(await mapIds(db.rooms)).toEqual(['m2', 'm3'])
  expect(await mapIds(db.connections)).toEqual(['m2', 'm3'])

  await deleteAdventure(db, 'a1')
  expect(await mapIds(db.rooms)).toEqual(['m3'])
  expect(await mapIds(db.connections)).toEqual(['m3'])
})
