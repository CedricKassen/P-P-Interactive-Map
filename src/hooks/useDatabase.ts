import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, use } from 'react'
import type { AppDatabase } from '../db/database'

/** Filled by `DatabaseProvider` once the database is open. */
export const DatabaseContext = createContext<AppDatabase | null>(null)

export function useDatabase(): AppDatabase {
  const db = use(DatabaseContext)
  if (!db) throw new Error('useDatabase must be used inside a DatabaseProvider')
  return db
}

const LOADING = Symbol('loading')
const NO_ROWS: never[] = []

/**
 * Runs a query and runs it again whenever what it read changes in the
 * database, from this tab or another. Until the first result is in, the list
 * is empty.
 *
 * @param deps what the query uses besides the database, like an effect's dependencies.
 */
export function useLiveRows<T>(query: (db: AppDatabase) => Promise<T[]>, deps: unknown[]): T[] {
  const db = useDatabase()
  return useLiveQuery(() => query(db), [db, ...deps], NO_ROWS as T[])
}

/** Like `useLiveRows`, for a single record that may not exist. */
export function useLiveRow<T>(
  query: (db: AppDatabase) => Promise<T | undefined>,
  deps: unknown[],
): { result: T | undefined; loading: boolean } {
  const db = useDatabase()
  const result = useLiveQuery(() => query(db), [db, ...deps], LOADING)
  return result === LOADING ? { result: undefined, loading: true } : { result, loading: false }
}
