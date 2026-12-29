import { useMemo } from 'react'
import { useLiveRows } from './useDatabase'

export type MapRef = { id: string; name: string }

/**
 * For every player and enemy of an adventure that stands on at least one map:
 * the maps it is placed on, sorted by name. Keyed by player/enemy id.
 */
export function useMapsByCharacter(adventureId: string): Map<string, MapRef[]> {
  const placements = useLiveRows(
    (db) => db.placements.where('adventureId').equals(adventureId).toArray(),
    [adventureId],
  )
  const maps = useLiveRows(
    (db) => db.maps.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )

  return useMemo(() => {
    const byCharacter = new Map<string, MapRef[]>()
    // Iterating the sorted maps keeps each character's list sorted as well.
    for (const map of maps) {
      for (const placement of placements) {
        if (placement.mapId !== map.id) continue
        const list = byCharacter.get(placement.characterId) ?? []
        list.push({ id: map.id, name: map.name })
        byCharacter.set(placement.characterId, list)
      }
    }
    return byCharacter
  }, [maps, placements])
}
