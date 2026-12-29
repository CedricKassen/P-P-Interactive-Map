import { useAtomValue } from 'jotai'
import type { ReactNode } from 'react'
import { DatabaseContext } from '../hooks/useDatabase'
import { databaseAtom } from '../state/database'

/** Suspends until the database is open, then exposes it to `useDatabase` and the live queries. */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const database = useAtomValue(databaseAtom)
  return <DatabaseContext value={database}>{children}</DatabaseContext>
}
