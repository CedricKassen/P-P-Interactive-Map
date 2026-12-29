import { useAtomValue } from 'jotai'
import type { ReactNode } from 'react'
import { RxDatabaseProvider } from 'rxdb/plugins/react'
import { databaseAtom } from '../state/database'

/** Suspends until the database is open, then exposes it to the RxDB hooks. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const database = useAtomValue(databaseAtom)
  return <RxDatabaseProvider database={database}>{children}</RxDatabaseProvider>
}
