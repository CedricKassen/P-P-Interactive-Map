import type { Dexie } from 'dexie'
import {
  applyOps,
  onChanges,
  readSnapshot,
  replaceWithSnapshot,
  type Op,
  type Snapshot,
} from './feed'

/**
 * A session shared between devices: one hosts, with the data in its database,
 * the others join and work on a copy of it. Every device writes to its own
 * database as it always does; what it writes is told to the others, who write
 * the same. This file is that exchange and knows nothing of how the messages
 * travel (see `peer.ts`).
 *
 * The host decides the order. Where two devices change the same record at
 * the same moment, the change that reaches the host last is the one all of
 * them end up with.
 */

export type Message =
  /** A guest's first words. `schema` is the version of its database: both have to store the same. */
  | { type: 'hello'; schema: number }
  | { type: 'refused'; reason: RefusalReason }
  /** The host's answer: all it has. */
  | { type: 'snapshot'; tables: Snapshot }
  /** Changes. A guest numbers its own, and the host answers each with an `ack`. */
  | { type: 'ops'; ops: Op[]; id?: number }
  | { type: 'ack'; id: number }

export type RefusalReason = 'version'

/** One end of a connection to another device: messages arrive whole and in order. */
export type Channel = {
  send(message: Message): void
  close(): void
}

/** What the owner of a channel is given to call. */
export type ChannelHandlers = {
  receive(message: Message): void
  closed(): void
}

export type HostSession = {
  /** A device has connected. */
  connect(channel: Channel): ChannelHandlers
  stop(): void
}

export function hostSession(
  db: Dexie,
  { onGuests }: { onGuests?: (count: number) => void } = {},
): HostSession {
  type Guest = { send(message: Message): void }
  const guests = new Set<Guest>()
  /** Changes from guests are written one after another, in the order they arrived. */
  let work: Promise<unknown> = Promise.resolve()

  const stopListening = onChanges(db, (ops, origin) => {
    for (const guest of guests) if (guest !== origin) guest.send({ type: 'ops', ops })
  })

  return {
    connect(channel) {
      // Until the snapshot is out, what happens meanwhile waits behind it.
      let waiting: Message[] | null = []
      const guest: Guest = {
        send: (message) => (waiting ? waiting.push(message) : channel.send(message)),
      }

      return {
        receive(message) {
          if (message.type === 'hello') {
            if (guests.has(guest)) return
            if (message.schema !== db.verno) {
              channel.send({ type: 'refused', reason: 'version' })
              return
            }
            // Listed before reading: a change the snapshot just misses is then sent after it.
            // One it already holds is sent again, which does no harm.
            guests.add(guest)
            onGuests?.(guests.size)
            void readSnapshot(db).then((tables) => {
              channel.send({ type: 'snapshot', tables })
              for (const queued of waiting ?? []) channel.send(queued)
              waiting = null
            })
          } else if (message.type === 'ops' && guests.has(guest) && Array.isArray(message.ops)) {
            const { ops, id } = message
            work = work
              .then(() => applyOps(db, ops, guest))
              // A change that cannot be written is still answered: the guest waits for it.
              .catch(() => undefined)
              .then(() => {
                if (id !== undefined && guests.has(guest)) guest.send({ type: 'ack', id })
              })
          }
        },
        closed() {
          if (guests.delete(guest)) onGuests?.(guests.size)
        },
      }
    },
    stop() {
      stopListening()
      guests.clear()
    },
  }
}

type GuestOptions = {
  /** The database holds what the host has, and follows it from now on. */
  onReady?: () => void
  onRefused?: (reason: RefusalReason) => void
}

/**
 * Joins a session over a channel to its host. `db` is the guest's copy:
 * whatever it holds is replaced by what the host has.
 */
export function joinSession(
  db: Dexie,
  channel: Channel,
  { onReady, onRefused }: GuestOptions = {},
): ChannelHandlers {
  const host = {}
  let ready = false
  let nextId = 1
  /** Own changes the host has not answered yet, and how many of them touch each record. */
  const sent = new Map<number, string[]>()
  const pending = new Map<string, number>()
  let work: Promise<unknown> = Promise.resolve()

  const keysOf = (ops: Op[]) =>
    ops.flatMap((op) =>
      'put' in op
        ? op.put.map((row) => `${op.table}:${row.id}`)
        : op.delete.map((id) => `${op.table}:${id}`),
    )
  const count = (keys: string[], by: number) => {
    for (const key of keys) {
      const left = (pending.get(key) ?? 0) + by
      if (left > 0) pending.set(key, left)
      else pending.delete(key)
    }
  }

  const stopListening = onChanges(db, (ops, origin) => {
    if (origin || !ready) return
    const id = nextId++
    const keys = keysOf(ops)
    sent.set(id, keys)
    count(keys, 1)
    channel.send({ type: 'ops', ops, id })
  })

  channel.send({ type: 'hello', schema: db.verno })

  return {
    receive(message) {
      if (message.type === 'snapshot') {
        work = work
          .then(() => replaceWithSnapshot(db, message.tables, host))
          .then(() => {
            ready = true
            onReady?.()
          })
          .catch(() => undefined)
      } else if (message.type === 'ops') {
        // A record with a change of its own on the way to the host keeps it: the host gets
        // that change after the one that arrives here, so that is what everyone ends up with.
        // Asked now, and again when writing in case another change was made in between.
        const overtaken = new Set(keysOf(message.ops).filter((key) => pending.has(key)))
        const keep = (table: string, id: string) =>
          !overtaken.has(`${table}:${id}`) && !pending.has(`${table}:${id}`)
        work = work.then(() => applyOps(db, message.ops, host, keep)).catch(() => undefined)
      } else if (message.type === 'ack') {
        count(sent.get(message.id) ?? [], -1)
        sent.delete(message.id)
      } else if (message.type === 'refused') {
        onRefused?.(message.reason)
      }
    },
    closed() {
      stopListening()
    },
  }
}
