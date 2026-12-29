import { afterEach, expect, test } from 'vitest'
import { createDatabase, type AppDatabase } from './database'

let db: AppDatabase | undefined

afterEach(async () => {
  await db?.remove()
  db = undefined
})

test('stores and queries places in IndexedDB', async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })

  await db.places.bulkInsert([
    { id: '1', name: 'Waterdeep', createdAt: new Date().toISOString() },
    { id: '2', name: 'Baldur’s Gate', createdAt: new Date().toISOString() },
  ])

  const places = await db.places.find({ sort: [{ name: 'asc' }] }).exec()
  expect(places.map((place) => place.name)).toEqual(['Baldur’s Gate', 'Waterdeep'])
})

test('rejects documents that do not match the schema', async () => {
  db = await createDatabase({ name: `test-${crypto.randomUUID()}` })

  // @ts-expect-error createdAt is required
  await expect(db.places.insert({ id: '1', name: 'Nowhere' })).rejects.toThrow()
})
