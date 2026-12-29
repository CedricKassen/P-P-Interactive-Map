import { afterEach, beforeEach, expect, test } from 'vitest'
import { deleteAdventure } from './adventures'
import { createDatabase, type AppDatabase } from './database'

let db: AppDatabase

beforeEach(async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })
})

afterEach(async () => {
  await db.remove()
})

const createdAt = new Date().toISOString()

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

test('deleting an adventure deletes its maps but no others', async () => {
  await db.adventures.bulkInsert([
    { id: 'a1', name: 'Lost Mine', createdAt },
    { id: 'a2', name: 'Dragon Heist', createdAt },
  ])
  await db.maps.bulkInsert([
    { id: 'm1', adventureId: 'a1', name: 'Phandalin', createdAt },
    { id: 'm2', adventureId: 'a2', name: 'Waterdeep', createdAt },
  ])

  await deleteAdventure(db, 'a1')

  expect((await db.adventures.find().exec()).map((doc) => doc.id)).toEqual(['a2'])
  expect((await db.maps.find().exec()).map((doc) => doc.id)).toEqual(['m2'])
})

test('rejects documents that do not match the schema', async () => {
  // @ts-expect-error adventureId is required
  await expect(db.maps.insert({ id: 'm1', name: 'Nowhere', createdAt })).rejects.toThrow()
})
