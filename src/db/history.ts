import type { AppDatabase } from './database'

/**
 * Undo and redo for one map, kept in memory: it lasts as long as the map is
 * open and is gone after a reload.
 *
 * Nothing that changes a map has to know how to take itself back. `run` looks
 * at the map's records before and after an action and remembers which of them
 * differ; undoing puts the earlier versions back, redoing the later ones. This
 * covers the floor plan (rooms, connections), who stands where (placements)
 * and the notes.
 */

const TABLES = ['rooms', 'connections', 'placements', 'notes'] as const
type TableName = (typeof TABLES)[number]
type Row = { id: string }
type Snapshot = Record<TableName, Map<string, Row>>
type Change = { table: TableName; id: string; before?: Row; after?: Row }

export type HistoryEntry = {
  /** What was done, in the user's words ("Moved Aria"). */
  label: string
  changes: Change[]
  mergeKey?: string
  at: number
}

/** Actions with the same merge key that follow each other this quickly are undone as one. */
const MERGE_WINDOW = 1500

export type MapHistory = {
  /**
   * Performs an action and remembers how to undo it. Actions are run one after
   * another, in the order they were asked for.
   * @param mergeKey set for steps that belong together, like presses of an arrow key.
   */
  run(label: string, action: () => Promise<unknown>, mergeKey?: string): Promise<void>
  /** @returns what was undone, if there was anything. */
  undo(): Promise<HistoryEntry | undefined>
  redo(): Promise<HistoryEntry | undefined>
  /** The entries that can be undone and redone, the next one last. For `useSyncExternalStore`. */
  getState(): HistoryState
  subscribe(listener: () => void): () => void
}

export type HistoryState = { undo: readonly HistoryEntry[]; redo: readonly HistoryEntry[] }

export function createMapHistory(db: AppDatabase, mapId: string, limit = 100): MapHistory {
  let state: HistoryState = { undo: [], redo: [] }
  const listeners = new Set<() => void>()
  let queue: Promise<unknown> = Promise.resolve()

  const set = (next: HistoryState) => {
    state = next
    for (const listener of listeners) listener()
  }
  /** Runs after everything asked for before it, also if that failed. */
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = queue.then(task, task)
    queue = result.catch(() => undefined)
    return result
  }

  async function snapshot(): Promise<Snapshot> {
    const [rooms, connections, placements, notes] = await Promise.all(
      TABLES.map((table) => db[table].where('mapId').equals(mapId).toArray()),
    )
    const byId = (rows: Row[] = []) => new Map(rows.map((row) => [row.id, row]))
    return {
      rooms: byId(rooms),
      connections: byId(connections),
      placements: byId(placements),
      notes: byId(notes),
    }
  }

  /** Writes one side of every change back, in one transaction. */
  async function apply(changes: Change[], side: 'before' | 'after') {
    await db.transaction('rw', db.rooms, db.connections, db.placements, db.notes, async () => {
      for (const change of changes) {
        const row = change[side]
        // The tables hold different record types; what is put back is what was read from them.
        const table = db[change.table] as unknown as {
          put(row: Row): Promise<unknown>
          delete(id: string): Promise<void>
        }
        if (row) await table.put(row)
        else await table.delete(change.id)
      }
    })
  }

  return {
    run: (label, action, mergeKey) =>
      enqueue(async () => {
        const before = await snapshot()
        await action()
        const changes = diff(before, await snapshot())
        if (changes.length === 0) return

        const now = Date.now()
        const last = state.undo.at(-1)
        const merged =
          last && mergeKey && last.mergeKey === mergeKey && now - last.at < MERGE_WINDOW
            ? { ...last, changes: mergeChanges(last.changes, changes), at: now }
            : null
        const entry = merged ?? { label, changes, mergeKey, at: now }
        const kept = merged ? state.undo.slice(0, -1) : state.undo
        set({ undo: [...kept, entry].slice(-limit), redo: [] })
      }),
    undo: () =>
      enqueue(async () => {
        const entry = state.undo.at(-1)
        if (!entry) return undefined
        await apply(entry.changes, 'before')
        set({ undo: state.undo.slice(0, -1), redo: [...state.redo, entry] })
        return entry
      }),
    redo: () =>
      enqueue(async () => {
        const entry = state.redo.at(-1)
        if (!entry) return undefined
        await apply(entry.changes, 'after')
        // Not mergeable any more: what follows a redo is a step of its own.
        const done = { ...entry, mergeKey: undefined }
        set({ undo: [...state.undo, done], redo: state.redo.slice(0, -1) })
        return entry
      }),
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function diff(before: Snapshot, after: Snapshot): Change[] {
  const changes: Change[] = []
  for (const table of TABLES) {
    for (const id of new Set([...before[table].keys(), ...after[table].keys()])) {
      const was = before[table].get(id)
      const is = after[table].get(id)
      if (JSON.stringify(was) !== JSON.stringify(is))
        changes.push({ table, id, before: was, after: is })
    }
  }
  return changes
}

/** Two sets of changes as one: from before the first to after the second. */
function mergeChanges(first: Change[], second: Change[]): Change[] {
  const key = (change: Change) => `${change.table}:${change.id}`
  const merged = new Map(first.map((change) => [key(change), change]))
  for (const change of second) {
    const earlier = merged.get(key(change))
    merged.set(key(change), earlier ? { ...earlier, after: change.after } : change)
  }
  return [...merged.values()]
}
