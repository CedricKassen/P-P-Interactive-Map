import { useMemo } from 'react'
import type { MapToken } from '../components/map/drawMap'
import { planOf, type Plan } from '../components/map/plan'
import type { AdventureDocType } from '../db/schemas/adventure'
import type { MapDocType } from '../db/schemas/map'
import type { NoteDocType } from '../db/schemas/note'
import type { CharacterKind } from '../db/schemas/placement'
import { useLiveRow } from './useDatabase'

/** A player or enemy of the adventure, and whether and where it stands on the map. */
export type MapCharacter = {
  id: string
  kind: CharacterKind
  name: string
  color: string
  /** Its token on this map, if it is placed. */
  token?: MapToken
}

export type MapData = {
  adventure: AdventureDocType
  map: MapDocType
  characters: MapCharacter[]
  /** The tokens on all floors. A token's id is that of its placement. */
  tokens: MapToken[]
  plan: Plan
  /** The notes on all floors, hidden ones included, oldest first: later ones lie on top. */
  notes: NoteDocType[]
}

/**
 * Everything a map screen shows, read together so that it arrives together:
 * the map is then drawn complete the first time, which fitting it to the
 * screen relies on.
 *
 * `data` is undefined for a map that does not exist, or not in this adventure.
 */
export function useMapData(
  adventureId: string,
  mapId: string,
): { loading: boolean; data: MapData | undefined } {
  const { result, loading } = useLiveRow(
    async (db) => {
      const [adventure, map] = await Promise.all([
        db.adventures.get(adventureId),
        db.maps.get(mapId),
      ])
      // A map reached through another adventure's URL does not exist at that URL.
      if (!adventure || !map || map.adventureId !== adventureId) return undefined
      const [players, enemies, placements, rooms, connections, notes] = await Promise.all([
        db.players.where('adventureId').equals(adventureId).sortBy('name'),
        db.enemies.where('adventureId').equals(adventureId).sortBy('name'),
        db.placements.where('mapId').equals(mapId).toArray(),
        db.rooms.where('mapId').equals(mapId).toArray(),
        db.connections.where('mapId').equals(mapId).toArray(),
        db.notes.where('mapId').equals(mapId).sortBy('createdAt'),
      ])
      // Oldest first: later rooms lie on top.
      rooms.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      return { adventure, map, players, enemies, placements, rooms, connections, notes }
    },
    [adventureId, mapId],
  )

  const data = useMemo<MapData | undefined>(() => {
    if (!result) return undefined
    const { adventure, map, players, enemies, placements, rooms, connections, notes } = result
    const placementOf = new Map(placements.map((placement) => [placement.characterId, placement]))
    const characters = [
      ...players.map((doc) => ({ kind: 'player' as const, doc })),
      ...enemies.map((doc) => ({ kind: 'enemy' as const, doc })),
    ].map(({ kind, doc }): MapCharacter => {
      const base = { id: doc.id, kind, name: doc.name, color: doc.color }
      const placement = placementOf.get(doc.id)
      if (!placement) return base
      const { id, x, y, floor } = placement
      return { ...base, token: { ...base, id, x, y, floor } }
    })
    return {
      adventure,
      map,
      characters,
      tokens: characters.flatMap((character) => (character.token ? [character.token] : [])),
      plan: planOf(rooms, connections),
      notes,
    }
  }, [result])

  return { loading, data }
}
