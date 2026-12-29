import { atom } from 'jotai'
import { createDatabase, requestPersistentStorage, type AppDatabase } from '../db/database'

/**
 * The single database connection, created the first time something reads this atom.
 * Reading it with `useAtomValue` suspends until the database is open.
 */
export const databaseAtom = atom<Promise<AppDatabase>>(async () => {
  void requestPersistentStorage()
  return createDatabase()
})
