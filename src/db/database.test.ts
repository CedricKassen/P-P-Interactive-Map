import { afterEach, beforeEach, expect, test } from 'vitest'
import { deleteAdventure } from './adventures'
import { createDatabase, type AppDatabase } from './database'
import { addEnemyToGroup, addEnemyToNewGroup, deleteEnemy, removeEnemyFromGroup } from './enemies'

let db: AppDatabase

beforeEach(async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })
})

afterEach(async () => {
  await db.remove()
})

const createdAt = new Date().toISOString()
const hero = { name: 'Hero', color: '#3b82f6' }
const goblin = { name: 'Goblin', color: '#ef4444' }

async function ids(collection: { find(): { exec(): Promise<{ primary: string }[]> } }) {
  return (await collection.find().exec()).map((doc) => doc.primary)
}

async function groupIdOf(enemyId: string) {
  return (await db.enemies.findOne(enemyId).exec())?.groupId
}

test('stores adventures and queries the maps of one adventure', async () => {
  await db.adventures.bulkInsert([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  await db.maps.bulkInsert([
    { id: 'm1', adventureId: 'a1', name: 'Wave Echo Cave', createdAt },
    { id: 'm2', adventureId: 'a1', name: 'Phandalin', createdAt },
    { id: 'm3', adventureId: 'a2', name: 'Waterdeep', createdAt },
  ])

  const maps = await db.maps
    .find({ selector: { adventureId: 'a1' }, sort: [{ name: 'asc' }] })
    .exec()

  expect(maps.map((map) => map.name)).toEqual(['Phandalin', 'Wave Echo Cave'])
})

test('deleting an adventure deletes everything in it but nothing else', async () => {
  await db.adventures.bulkInsert([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  for (const adventureId of ['a1', 'a2']) {
    await db.maps.insert({ id: `m-${adventureId}`, adventureId, name: 'Map', createdAt })
    await db.players.insert({ id: `p-${adventureId}`, adventureId, ...hero, createdAt })
    await db.enemies.insert({ id: `e-${adventureId}`, adventureId, ...goblin, createdAt })
    await addEnemyToNewGroup(db, `e-${adventureId}`)
  }

  await deleteAdventure(db, 'a1')

  expect(await ids(db.adventures)).toEqual(['a2'])
  expect(await ids(db.maps)).toEqual(['m-a2'])
  expect(await ids(db.players)).toEqual(['p-a2'])
  expect(await ids(db.enemies)).toEqual(['e-a2'])
  const groups = await db.enemyGroups.find().exec()
  expect(groups.map((group) => group.adventureId)).toEqual(['a2'])
})

test('enemies join a new group, join an existing group and leave again', async () => {
  await db.enemies.bulkInsert([
    { id: 'e1', adventureId: 'a1', ...goblin, createdAt },
    { id: 'e2', adventureId: 'a1', ...goblin, createdAt },
  ])

  await addEnemyToNewGroup(db, 'e1')
  const [group] = await db.enemyGroups.find().exec()
  expect(group?.adventureId).toBe('a1')

  await addEnemyToGroup(db, 'e2', group!.id)
  expect(await groupIdOf('e1')).toBe(group!.id)
  expect(await groupIdOf('e2')).toBe(group!.id)

  await removeEnemyFromGroup(db, 'e1')
  expect(await groupIdOf('e1')).toBeUndefined()
  expect(await db.enemyGroups.count().exec()).toBe(1)
})

test('a group disappears when its last enemy leaves, moves on or is deleted', async () => {
  await db.enemies.bulkInsert([
    { id: 'e1', adventureId: 'a1', ...goblin, createdAt },
    { id: 'e2', adventureId: 'a1', ...goblin, createdAt },
  ])

  await addEnemyToNewGroup(db, 'e1')
  await removeEnemyFromGroup(db, 'e1')
  expect(await db.enemyGroups.count().exec()).toBe(0)

  // Moving the only member to a new group replaces the old group.
  await addEnemyToNewGroup(db, 'e1')
  await addEnemyToNewGroup(db, 'e1')
  expect(await db.enemyGroups.count().exec()).toBe(1)

  await deleteEnemy(db, 'e1')
  expect(await db.enemyGroups.count().exec()).toBe(0)
  expect(await ids(db.enemies)).toEqual(['e2'])
})

test('rejects a color that is not a hex color', async () => {
  await expect(
    db.players.insert({ id: 'p1', adventureId: 'a1', name: 'Hero', color: 'blue', createdAt }),
  ).rejects.toThrow()
})

test('rejects documents that do not match the schema', async () => {
  // @ts-expect-error adventureId is required
  await expect(db.maps.insert({ id: 'm1', name: 'Nowhere', createdAt })).rejects.toThrow()
})
