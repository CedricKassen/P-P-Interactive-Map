import type { DBCore, DBCoreMutateRequest, DBCoreTable, Dexie } from 'dexie'

/**
 * What a transaction did to one table, as it can be repeated on another
 * device: whole records to store, or ids to delete. Every record has its id in
 * it, so this needs no knowledge of what the records are.
 */
export type Op = { table: string; put: Row[] } | { table: string; delete: string[] }
export type Row = { id: string }

/** Who made a change: nothing for this device, a value of the caller's choice for `applyOps`. */
export type Origin = object | undefined

type Listener = (ops: Op[], origin: Origin) => void

type Feed = {
  listeners: Set<Listener>
  /** The transactions that are open and have written something, with what they wrote so far. */
  open: WeakMap<object, Op[]>
  origins: WeakMap<object, object>
}

const feeds = new WeakMap<Dexie, Feed>()

/**
 * Makes a database report what is written to it. Has to be called before the
 * database is opened. Costs nothing while nobody listens.
 */
export function installChangeFeed(db: Dexie): void {
  const feed: Feed = { listeners: new Set(), open: new WeakMap(), origins: new WeakMap() }
  feeds.set(db, feed)

  const record = (trans: object, op: Op) => {
    let ops = feed.open.get(trans)
    if (!ops) {
      ops = []
      feed.open.set(trans, ops)
      const written = ops
      // Told only once the transaction is through: what is rolled back never happened.
      ;(trans as IDBTransaction).addEventListener('complete', () => {
        // A copy as it is stored: without what cannot be sent, and out of the writer's hands.
        const sent = JSON.parse(JSON.stringify(written)) as Op[]
        for (const listener of [...feed.listeners]) listener(sent, feed.origins.get(trans))
      })
    }
    ops.push(op)
  }

  const observe = (name: string, table: DBCoreTable): DBCoreTable => ({
    ...table,
    async mutate(request: DBCoreMutateRequest) {
      if (feed.listeners.size === 0) return table.mutate(request)

      if (request.type === 'deleteRange') {
        // A range says nothing to a device that holds other records: name them.
        const { result } = await table.query({
          trans: request.trans,
          values: false,
          query: { index: table.schema.primaryKey, range: request.range },
        })
        const response = await table.mutate(request)
        if (result.length > 0) record(request.trans, { table: name, delete: result as string[] })
        return response
      }

      const response = await table.mutate(request)
      if (request.type === 'delete') {
        record(request.trans, { table: name, delete: request.keys as string[] })
      } else {
        const put = (request.values as Row[]).filter((_, index) => !response.failures[index])
        if (put.length > 0) record(request.trans, { table: name, put })
      }
      return response
    },
  })

  db.use({
    stack: 'dbcore',
    name: 'changeFeed',
    create: (down: DBCore): DBCore => ({
      ...down,
      table: (name) => observe(name, down.table(name)),
    }),
  })
}

const feedOf = (db: Dexie): Feed => {
  const feed = feeds.get(db)
  if (!feed) throw new Error('This database has no change feed')
  return feed
}

/**
 * Calls `listener` after every transaction that wrote something, with what it
 * wrote, in the order the transactions went through.
 * @returns a function that stops it.
 */
export function onChanges(db: Dexie, listener: Listener): () => void {
  const { listeners } = feedOf(db)
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * Repeats changes from another device, in one transaction. Tables this
 * database does not have are left out. Listeners are told like of any other
 * change, with `origin` to tell whose it was.
 *
 * @param keep asked for every record once the transaction has begun, when no
 * other can get in between any more: false leaves the record as it is here.
 */
export async function applyOps(
  db: Dexie,
  ops: Op[],
  origin: object,
  keep: (table: string, id: string) => boolean = () => true,
): Promise<void> {
  const known = ops.filter((op) => db.tables.some((table) => table.name === op.table))
  if (known.length === 0) return
  const tables = [...new Set(known.map((op) => op.table))]
  await db.transaction('rw', tables, async (transaction) => {
    feedOf(db).origins.set(transaction.idbtrans, origin)
    for (const op of known) {
      const table = db.table<Row, string>(op.table)
      // Asked for after a first read: only then has this transaction the tables to itself.
      await table.limit(1).primaryKeys()
      if ('put' in op) await table.bulkPut(op.put.filter((row) => keep(op.table, row.id)))
      else await table.bulkDelete(op.delete.filter((id) => keep(op.table, id)))
    }
  })
}

/** Everything in the database, by table. */
export type Snapshot = Record<string, Row[]>

export async function readSnapshot(db: Dexie): Promise<Snapshot> {
  return db.transaction('r', db.tables, async () => {
    const rows = await Promise.all(db.tables.map((table) => table.toArray() as Promise<Row[]>))
    return Object.fromEntries(db.tables.map((table, index) => [table.name, rows[index]!]))
  })
}

/** Makes the database hold what the snapshot holds and nothing else, in one transaction. */
export async function replaceWithSnapshot(
  db: Dexie,
  snapshot: Snapshot,
  origin: object,
): Promise<void> {
  await db.transaction('rw', db.tables, async (transaction) => {
    feedOf(db).origins.set(transaction.idbtrans, origin)
    for (const table of db.tables) {
      await table.clear()
      await table.bulkPut(snapshot[table.name] ?? [])
    }
  })
}
