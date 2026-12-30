import { afterEach, beforeEach, expect, test } from 'vitest'
import { Dexie } from 'dexie'
import { deleteAdventure } from './adventures'
import { deleteCatalogueEntry } from './catalogue'
import { createDatabase, type AppDatabase } from './database'
import {
  addEnemy,
  addEnemyToGroup,
  addEnemyToNewGroup,
  deleteEnemy,
  removeEnemyFromGroup,
  renameEnemyGroup,
} from './enemies'
import { addItemToMap, deleteItem } from './items'
import { deleteMap } from './maps'
import { addNote } from './notes'
import { applyPlanEdit, type PlanEdit } from './plan'
import {
  changePlacementFloor,
  movePlacement,
  placeOnMap,
  placementId,
  removeFromMap,
} from './placements'
import { deletePlayer } from './players'
import { countDeleted, restore } from './trash'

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

  expect(await deleteCatalogueEntry(db, 't1')).toBeNull()
  expect(await deleteCatalogueEntry(db, 'i1')).toHaveLength(1)
  expect(await ids(db.catalogue)).toEqual(['t1'])

  await deleteEnemy(db, 'e1')
  expect(await deleteCatalogueEntry(db, 't1')).toHaveLength(1)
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
    await addNote(db, { id: `note-${map.mapId}`, ...map, floor: 0, at: { x: 10, y: 20 } })
  }
  const mapIds = async (table: typeof db.rooms | typeof db.connections | typeof db.notes) =>
    (await table.toArray()).map((record) => record.mapId).sort()

  const deleted = await deleteMap(db, 'm1')
  expect(await mapIds(db.rooms)).toEqual(['m2', 'm3'])
  expect(await mapIds(db.connections)).toEqual(['m2', 'm3'])
  expect(await mapIds(db.notes)).toEqual(['m2', 'm3'])
  // The notes come back with the map.
  await restore(db, deleted)
  expect(await mapIds(db.notes)).toEqual(['m1', 'm2', 'm3'])

  await deleteAdventure(db, 'a1')
  expect(await mapIds(db.rooms)).toEqual(['m3'])
  expect(await mapIds(db.connections)).toEqual(['m3'])
  expect(await mapIds(db.notes)).toEqual(['m3'])
})

test('rooms stored before they had numbers are numbered per map, in the order they were made', async () => {
  // The database as the first version of the app left it.
  const name = `test-${crypto.randomUUID()}`
  const old = new Dexie(name)
  old.version(1).stores({
    catalogue: 'id, [kind+name]',
    adventures: 'id, name',
    maps: 'id, [adventureId+name]',
    players: 'id, [adventureId+name]',
    enemies: 'id, [adventureId+name], groupId, typeId',
    enemyGroups: 'id, [adventureId+createdAt]',
    placements: 'id, adventureId, mapId, characterId',
    rooms: 'id, adventureId, mapId',
    connections: 'id, adventureId, mapId, roomId, toRoomId',
  })
  const room = (id: string, mapId: string, createdAt: string) => ({
    id,
    adventureId: 'a1',
    mapId,
    floor: 0,
    x: 0,
    y: 0,
    width: 2,
    height: 2,
    createdAt,
  })
  await old
    .table('rooms')
    .bulkAdd([
      room('late', 'm1', '2026-03-01T10:00:00.000Z'),
      room('early', 'm1', '2026-01-01T10:00:00.000Z'),
      room('middle', 'm1', '2026-02-01T10:00:00.000Z'),
      room('other', 'm2', '2026-02-15T10:00:00.000Z'),
    ])
  await old.table('enemyGroups').add({ id: 'g1', adventureId: 'a1', createdAt })
  old.close()

  const upgraded = await createDatabase({ name })
  try {
    const numbers = Object.fromEntries(
      (await upgraded.rooms.toArray()).map((r) => [r.id, r.number]),
    )
    expect(numbers).toEqual({ early: 1, middle: 2, late: 3, other: 1 })
    // Nothing else was touched, and the next room continues the count.
    expect(await upgraded.enemyGroups.get('g1')).toEqual({ id: 'g1', adventureId: 'a1', createdAt })
    await applyPlanEdit(
      upgraded,
      { adventureId: 'a1', mapId: 'm1' },
      { type: 'createRoom', floor: 0, rect: { x: 5, y: 5, width: 1, height: 1 } },
    )
    expect(
      (await upgraded.rooms.where('mapId').equals('m1').toArray()).map((r) => r.number).sort(),
    ).toEqual([1, 2, 3, 4])
  } finally {
    await upgraded.delete()
  }
})

test('a room keeps its number when others are deleted, and can be named and unnamed', async () => {
  const onMap = { adventureId: 'a1', mapId: 'm1' }
  const make = (x: number): PlanEdit => ({
    type: 'createRoom',
    floor: 0,
    rect: { x, y: 0, width: 1, height: 1 },
  })
  await applyPlanEdit(db, onMap, make(0))
  await applyPlanEdit(db, onMap, make(2))
  const [first, second] = await db.rooms.toCollection().sortBy('number')
  await applyPlanEdit(db, onMap, { type: 'delete', kind: 'room', id: first!.id })
  await applyPlanEdit(db, onMap, make(4))
  expect((await db.rooms.toCollection().sortBy('number')).map((r) => r.number)).toEqual([2, 3])

  await applyPlanEdit(db, onMap, { type: 'renameRoom', id: second!.id, name: '  Vault ' })
  expect((await db.rooms.get(second!.id))?.name).toBe('Vault')
  await applyPlanEdit(db, onMap, { type: 'renameRoom', id: second!.id, name: ' ' })
  expect(await db.rooms.get(second!.id)).not.toHaveProperty('name')
})

test('what a delete took away can be put back exactly: an adventure with everything in it', async () => {
  await db.adventures.add({ id: 'a1', name: 'Lost Mine', createdAt })
  await db.maps.add({ id: 'm1', adventureId: 'a1', name: 'Map', createdAt })
  await db.players.add({ id: 'p1', adventureId: 'a1', ...hero, createdAt })
  await db.enemies.add({ id: 'e1', adventureId: 'a1', ...goblin, createdAt })
  await addEnemyToNewGroup(db, 'e1')
  await placeOnMap(db, {
    adventureId: 'a1',
    mapId: 'm1',
    kind: 'player',
    characterId: 'p1',
    at: { x: 1, y: 2 },
  })
  await applyPlanEdit(
    db,
    { adventureId: 'a1', mapId: 'm1' },
    { type: 'createRoom', floor: 0, rect: { x: 0, y: 0, width: 2, height: 2 } },
  )
  const tables = [
    db.adventures,
    db.maps,
    db.players,
    db.enemies,
    db.enemyGroups,
    db.placements,
    db.rooms,
  ]
  const everything = () => Promise.all(tables.map((table) => table.toArray()))
  const before = await everything()

  // A map alone first: its rooms and placements go and come back with it.
  const map = await deleteMap(db, 'm1')
  expect(countDeleted(map, 'rooms')).toBe(1)
  expect(countDeleted(map, 'placements')).toBe(1)
  expect(await db.rooms.count()).toBe(0)
  await restore(db, map)
  expect(await everything()).toEqual(before)

  const adventure = await deleteAdventure(db, 'a1')
  expect((await everything()).flat()).toEqual([])
  await restore(db, adventure)
  expect(await everything()).toEqual(before)
})

test('deleting the last enemy of a group and restoring it brings the group back too', async () => {
  await db.enemies.add({ id: 'e1', adventureId: 'a1', ...goblin, createdAt })
  await addEnemyToNewGroup(db, 'e1')
  const [group] = await db.enemyGroups.toArray()
  await renameEnemyGroup(db, group!.id, ' Ambush ')

  const deleted = await deleteEnemy(db, 'e1')
  expect(await db.enemyGroups.count()).toBe(0)
  await restore(db, deleted)
  expect(await db.enemyGroups.toArray()).toMatchObject([{ id: group!.id, name: 'Ambush' }])
  expect(await groupIdOf('e1')).toBe(group!.id)

  // A blank name takes the name away again.
  await renameEnemyGroup(db, group!.id, '  ')
  expect(await db.enemyGroups.get(group!.id)).not.toHaveProperty('name')
})

test('an enemy is added with its type by name: found whatever its capitals, or added to the catalogue', async () => {
  await db.catalogue.add({ id: 't1', kind: 'enemy', name: 'Goblin', createdAt })
  await db.catalogue.add({ id: 'i1', kind: 'item', name: 'Orc', createdAt })
  const enemy = { adventureId: 'a1', color: '#ef4444' }

  await addEnemy(db, { ...enemy, name: 'Snik', typeName: ' goblin ' })
  // An item of the same name is not an enemy type.
  await addEnemy(db, { ...enemy, name: 'Grum', typeName: 'Orc' })

  const types = await db.catalogue.where('kind').equals('enemy').sortBy('name')
  expect(types.map((type) => type.name)).toEqual(['Goblin', 'Orc'])
  const byName = Object.fromEntries((await db.enemies.toArray()).map((e) => [e.name, e.typeId]))
  expect(byName).toEqual({ Snik: 't1', Grum: types[1]!.id })
})

test('deleting an item takes it off its map, and both come back when that is undone', async () => {
  const on = { adventureId: 'a1', mapId: 'm1' }
  await addItemToMap(db, { id: 'i1', ...on, name: 'Chest', at: { x: 5, y: 6 }, floor: 0 })
  await addItemToMap(db, { id: 'i2', ...on, name: 'Key', at: { x: 7, y: 8 }, floor: 0 })

  const deleted = await deleteItem(db, 'i1')
  expect((await db.items.toArray()).map((item) => item.name)).toEqual(['Key'])
  expect((await db.placements.toArray()).map((p) => p.characterId)).toEqual(['i2'])

  await restore(db, deleted)
  expect(await db.items.get('i1')).toMatchObject({ name: 'Chest' })
  expect(await db.placements.get(placementId('m1', 'i1'))).toMatchObject({ kind: 'item', x: 5 })
})
