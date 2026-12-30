import { afterEach, expect, test } from 'vitest'
import { createDatabase, type AppDatabase } from '../db/database'
import { movePlacement, nudgePlacement, placeOnMap, removePlacement } from '../db/placements'
import { createSampleAdventure, type SampleNames } from '../db/sample'
import {
  hostSession,
  joinSession,
  type Channel,
  type ChannelHandlers,
  type Message,
} from './session'

const open: AppDatabase[] = []
let serial = 0

async function database() {
  const db = await createDatabase({ name: `sync-test-${serial++}` })
  open.push(db)
  return db
}

afterEach(async () => {
  await Promise.all(open.splice(0).map((db) => db.delete()))
})

/** Two ends of a connection. Messages are delivered in order, each in a task of its own, or held back. */
function link() {
  const queues = { toGuest: [] as Message[], toHost: [] as Message[] }
  const handlers: { guest?: ChannelHandlers; host?: ChannelHandlers } = {}
  let held = false
  const pump = () => {
    if (held) return
    setTimeout(() => {
      while (!held && queues.toHost.length) handlers.host!.receive(queues.toHost.shift()!)
      while (!held && queues.toGuest.length) handlers.guest!.receive(queues.toGuest.shift()!)
    })
  }
  const end = (queue: Message[]): Channel => ({
    send: (message) => {
      queue.push(JSON.parse(JSON.stringify(message)) as Message)
      pump()
    },
    close: () => undefined,
  })
  return {
    hostEnd: end(queues.toGuest),
    guestEnd: end(queues.toHost),
    handlers,
    hold: () => (held = true),
    release: () => {
      held = false
      pump()
    },
  }
}

/** Everything in a database, by table. */
async function readSnapshot(db: AppDatabase) {
  const rows = await Promise.all(db.tables.map((table) => table.toArray()))
  return Object.fromEntries(db.tables.map((table, index) => [table.name, rows[index]]))
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 60))

const names: SampleNames = {
  adventure: 'Lost Mine',
  map: 'Cave',
  players: ['Aria', 'Bram', 'Cyd'],
  enemyType: 'Goblin',
  enemy: (number: number) => `Goblin ${number}`,
  group: 'Guards',
  rooms: ['A', 'B', 'C', 'D'],
}

async function session(guests = 1, hostDb?: AppDatabase) {
  hostDb ??= await database()
  const sample = await createSampleAdventure(hostDb, names)
  const host = hostSession(hostDb, sample.adventureId)
  const joined = []
  for (let index = 0; index < guests; index++) {
    const db = await database()
    const wire = link()
    wire.handlers.host = host.connect(wire.hostEnd)
    const ready = new Promise<void>((resolve) => {
      wire.handlers.guest = joinSession(db, wire.guestEnd, { onReady: () => resolve() })
    })
    await ready
    joined.push({ db, wire })
  }
  return { hostDb, host, sample, guests: joined }
}

test('a guest starts with everything the host has', async () => {
  const { hostDb, guests } = await session()
  expect(await readSnapshot(guests[0]!.db)).toEqual(await readSnapshot(hostDb))
  expect(await guests[0]!.db.adventures.count()).toBe(1)
})

test('what the host changes arrives at every guest', async () => {
  const { hostDb, guests } = await session(2)
  const placement = (await hostDb.placements.toArray())[0]!
  await movePlacement(hostDb, placement.id, { x: 777, y: 333 })
  await hostDb.players.filter((player) => player.name === 'Aria').modify({ name: 'Ariadne' })
  await removePlacement(hostDb, (await hostDb.placements.toArray())[1]!.id)
  await settled()
  for (const guest of guests)
    expect(await readSnapshot(guest.db)).toEqual(await readSnapshot(hostDb))
  expect(await guests[1]!.db.placements.get(placement.id)).toMatchObject({ x: 777, y: 333 })
})

test('what a guest changes arrives at the host and the other guests', async () => {
  const { hostDb, guests } = await session(2)
  const [first, second] = guests
  const placement = (await first!.db.placements.toArray())[0]!
  await nudgePlacement(first!.db, placement.id, { x: 10, y: 0 })
  await nudgePlacement(first!.db, placement.id, { x: 10, y: 0 })
  await settled()
  expect((await hostDb.placements.get(placement.id))!.x).toBe(placement.x + 20)
  expect((await second!.db.placements.get(placement.id))!.x).toBe(placement.x + 20)
})

test('only the shared adventure leaves the host, and only it can be changed from outside', async () => {
  const hostDb = await database()
  const other = await createSampleAdventure(hostDb, { ...names, adventure: 'Private' })
  const { sample, guests, host } = await session(1, hostDb)
  const { db, wire } = guests[0]!
  expect((await db.adventures.toArray()).map((adventure) => adventure.id)).toEqual([
    sample.adventureId,
  ])
  expect(await db.maps.count()).toBe(1)
  expect(await db.catalogue.count()).toBe(await hostDb.catalogue.count())

  // What the host does elsewhere stays there.
  await hostDb.players.add({
    ...(await hostDb.players.toArray())[0]!,
    id: 'p',
    adventureId: other.adventureId,
  })
  await hostDb.players.add({
    ...(await hostDb.players.toArray())[0]!,
    id: 'q',
    adventureId: sample.adventureId,
  })
  await settled()
  expect(await db.players.get('p')).toBeUndefined()
  expect(await db.players.get('q')).toBeDefined()

  // A guest that reaches for what it was not given gets nowhere.
  const otherMap = (await hostDb.maps.get(other.mapId))!
  wire.guestEnd.send({
    type: 'ops',
    id: 99,
    ops: [
      { table: 'maps', put: [{ ...otherMap, name: 'Taken' } as { id: string }] },
      { table: 'maps', delete: [other.mapId] },
      { table: 'adventures', delete: [sample.adventureId] },
      { table: 'players', delete: ['q'] },
    ],
  })
  await settled()
  expect((await hostDb.maps.get(other.mapId))?.name).toBe(otherMap.name)
  expect(await hostDb.adventures.count()).toBe(2)
  expect(await hostDb.players.get('q')).toBeUndefined()
  host.stop()
})

test('guests are told what to look at, and those who join later if it is kept', async () => {
  const hostDb = await database()
  const sample = await createSampleAdventure(hostDb, names)
  const host = hostSession(hostDb, sample.adventureId)
  const join = async () => {
    const seen: unknown[] = []
    const wire = link()
    wire.handlers.host = host.connect(wire.hostEnd)
    await new Promise<void>((resolve) => {
      wire.handlers.guest = joinSession(open[0]!, wire.guestEnd, {
        onReady: () => resolve(),
        onView: (view) => seen.push(view),
      })
    })
    return seen
  }
  const view = { mapId: sample.mapId, floor: 1, bounds: { x: 0, y: 0, width: 100, height: 50 } }
  const first = await join()
  host.show(view)
  await settled()
  expect(first).toEqual([view])
  expect(await join().then(async (seen) => (await settled(), seen))).toEqual([])
  host.show({ ...view, floor: 2 }, true)
  expect(await join().then(async (seen) => (await settled(), seen))).toEqual([
    { ...view, floor: 2 },
  ])
})

test('a change that is rolled back is not told', async () => {
  const { hostDb, guests } = await session()
  const before = await readSnapshot(hostDb)
  await hostDb
    .transaction('rw', hostDb.players, async () => {
      await hostDb.players.toCollection().modify({ name: 'Nobody' })
      throw new Error('no')
    })
    .catch(() => undefined)
  await settled()
  expect(await readSnapshot(guests[0]!.db)).toEqual(before)
})

test('host and guest changing the same record at once end up with the same', async () => {
  const { hostDb, guests } = await session()
  const { db, wire } = guests[0]!
  const placement = (await hostDb.placements.toArray())[0]!

  // Neither has heard of the other's change when it makes its own.
  wire.hold()
  await movePlacement(hostDb, placement.id, { x: 1, y: 1 })
  await movePlacement(db, placement.id, { x: 2, y: 2 })
  await movePlacement(db, placement.id, { x: 3, y: 3 })
  wire.release()
  await settled()

  // The guest's reached the host last.
  expect(await hostDb.placements.get(placement.id)).toMatchObject({ x: 3, y: 3 })
  expect(await db.placements.get(placement.id)).toMatchObject({ x: 3, y: 3 })

  // Once that is settled the host is heard again.
  await movePlacement(hostDb, placement.id, { x: 4, y: 4 })
  await settled()
  expect(await db.placements.get(placement.id)).toMatchObject({ x: 4, y: 4 })
})

test('a guest that joins while the host is busy misses nothing', async () => {
  const hostDb = await database()
  const sample = await createSampleAdventure(hostDb, names)
  const host = hostSession(hostDb, sample.adventureId)
  const db = await database()
  const wire = link()
  wire.handlers.host = host.connect(wire.hostEnd)
  const ready = new Promise<void>((resolve) => {
    wire.handlers.guest = joinSession(db, wire.guestEnd, { onReady: () => resolve() })
  })
  const writes = Array.from({ length: 20 }, (_, index) =>
    placeOnMap(hostDb, {
      adventureId: sample.adventureId,
      mapId: sample.mapId,
      kind: 'enemy',
      characterId: `extra-${index}`,
      at: { x: index, y: index },
    }).then(() => new Promise((resolve) => setTimeout(resolve, 1))),
  )
  await Promise.all([ready, ...writes])
  await settled()
  expect(await readSnapshot(db)).toEqual(await readSnapshot(hostDb))
})

test('a guest with another version of the database is refused', async () => {
  const hostDb = await database()
  const host = hostSession(hostDb, 'none')
  const sent: Message[] = []
  const handlers = host.connect({ send: (message) => sent.push(message), close: () => undefined })
  handlers.receive({ type: 'hello', schema: hostDb.verno + 1 })
  await settled()
  expect(sent).toEqual([{ type: 'refused', reason: 'version' }])
})

test('the guest count follows who is connected', async () => {
  const hostDb = await database()
  const counts: number[] = []
  const host = hostSession(hostDb, 'none', { onGuests: (count) => counts.push(count) })
  const handlers = host.connect({ send: () => undefined, close: () => undefined })
  handlers.receive({ type: 'hello', schema: hostDb.verno })
  handlers.closed()
  expect(counts).toEqual([1, 0])
})
