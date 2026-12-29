import { allTables, type AppDatabase, type AppTables } from './database'

/**
 * What a delete took away, so that it can be put back: every deleted record,
 * with the table it came from. Kept in memory by whoever offers the undo.
 */
export type Deleted = { table: keyof AppTables; rows: { id: string }[] }[]

/** Reads the records a delete is about to remove. Call inside the delete's transaction. */
export async function collect(
  table: keyof AppTables,
  rows: Promise<{ id: string }[]> | { id: string }[],
): Promise<Deleted> {
  const found = await rows
  return found.length ? [{ table, rows: found }] : []
}

/** How many records of a table a delete removed. */
export function countDeleted(deleted: Deleted, table: keyof AppTables): number {
  return deleted
    .filter((part) => part.table === table)
    .reduce((sum, part) => sum + part.rows.length, 0)
}

/**
 * Puts deleted records back as they were, in one transaction.
 *
 * A record that has since been recreated under the same id is overwritten;
 * ids are random, so that does not happen by accident.
 */
export async function restore(db: AppDatabase, deleted: Deleted): Promise<void> {
  await db.transaction('rw', allTables(db), async () => {
    for (const { table, rows } of deleted) {
      // The tables hold different record types; what is put back is what was read from them.
      await (db[table] as unknown as { bulkPut(rows: unknown[]): Promise<unknown> }).bulkPut(rows)
    }
  })
}
