import { useAtom } from 'jotai'
import { useState, type FormEvent } from 'react'
import { useLiveRxQuery, useRxCollection } from 'rxdb/plugins/react'
import type { PlaceDocType } from '../db/schemas/place'
import { selectedPlaceIdAtom } from '../state/ui'

const allPlacesByName = { selector: {}, sort: [{ name: 'asc' as const }] }

/** Example feature showing RxDB (data) and Jotai (UI state) working together. */
export function PlaceList() {
  const collection = useRxCollection<PlaceDocType>('places')
  const { results: places } = useLiveRxQuery<PlaceDocType>({
    collection: 'places',
    query: allPlacesByName,
  })
  const [selectedId, setSelectedId] = useAtom(selectedPlaceIdAtom)
  const [name, setName] = useState('')

  async function addPlace(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !collection) return
    await collection.insert({
      id: crypto.randomUUID(),
      name: trimmed,
      createdAt: new Date().toISOString(),
    })
    setName('')
  }

  return (
    <section>
      <form onSubmit={addPlace}>
        <label>
          New place <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit">Add</button>
      </form>

      {places.length === 0 ? (
        <p>No places yet.</p>
      ) : (
        <ul>
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                aria-pressed={place.id === selectedId}
                onClick={() => setSelectedId(place.id)}
              >
                {place.name}
              </button>
              <button
                type="button"
                aria-label={`Delete ${place.name}`}
                onClick={() => place.remove()}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
