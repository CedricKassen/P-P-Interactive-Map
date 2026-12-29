import { Suspense } from 'react'
import { DatabaseProvider } from './components/DatabaseProvider'
import { PlaceList } from './components/PlaceList'
import { PwaStatus } from './components/PwaStatus'

export function App() {
  return (
    <main>
      <h1>P&amp;P Interactive Map</h1>
      <Suspense fallback={<p>Opening local database…</p>}>
        <DatabaseProvider>
          <PlaceList />
        </DatabaseProvider>
      </Suspense>
      <PwaStatus />
    </main>
  )
}
