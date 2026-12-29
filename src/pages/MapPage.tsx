import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useDatabase, useLiveRow, useLiveRows } from '../hooks/useDatabase'
import { Breadcrumbs } from '../components/Breadcrumbs'
import type { MapToken } from '../components/map/drawMap'
import { MapCanvas, type MapCanvasHandle } from '../components/map/MapCanvas'
import { MapCharacters, type MapCharacter } from '../components/map/MapCharacters'
import { planOf, type Plan } from '../components/map/plan'
import { applyPlanEdit } from '../db/plan'
import {
  changePlacementFloor,
  movePlacement,
  nudgePlacement,
  placeOnMap,
  removeFromMap,
  removePlacement,
} from '../db/placements'
import { paths } from '../paths'
import { NotFoundPage } from './NotFoundPage'

/**
 * `/:adventureId/:mapId` — a single map: its floor plan, which is drawn here,
 * with the players and enemies standing on it.
 */
export function MapPage() {
  const { t } = useTranslation()
  const { adventureId = '', mapId = '' } = useParams()
  const db = useDatabase()
  const adventure = useLiveRow((db) => db.adventures.get(adventureId), [adventureId])
  const map = useLiveRow((db) => db.maps.get(mapId), [mapId])
  const canvas = useRef<MapCanvasHandle>(null)
  /** The floor that is shown. Every map starts on floor 0. */
  const [floor, setFloor] = useState(0)

  const players = useLiveRows(
    (db) => db.players.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const enemies = useLiveRows(
    (db) => db.enemies.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const placements = useLiveRows(
    (db) => db.placements.where('mapId').equals(mapId).toArray(),
    [mapId],
  )
  // Oldest first: a room's number is its place in this order, and later rooms lie on top.
  const rooms = useLiveRows(
    async (db) =>
      (await db.rooms.where('mapId').equals(mapId).toArray()).sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      ),
    [mapId],
  )
  const connections = useLiveRows(
    (db) => db.connections.where('mapId').equals(mapId).toArray(),
    [mapId],
  )
  const plan = useMemo<Plan>(() => planOf(rooms, connections), [rooms, connections])

  if (adventure.loading || map.loading) return null
  // A map reached through another adventure's URL does not exist at that URL.
  if (!adventure.result || !map.result || map.result.adventureId !== adventureId) {
    return <NotFoundPage />
  }

  const placementOf = new Map(placements.map((placement) => [placement.characterId, placement]))
  const characters: MapCharacter[] = [
    ...players.map((player) => ({ kind: 'player' as const, doc: player })),
    ...enemies.map((enemy) => ({ kind: 'enemy' as const, doc: enemy })),
  ].map(({ kind, doc }) => ({
    id: doc.id,
    kind,
    name: doc.name,
    color: doc.color,
    placed: placementOf.has(doc.id),
    floor: placementOf.get(doc.id)?.floor,
  }))
  const tokens: MapToken[] = characters.flatMap((character) => {
    const placement = placementOf.get(character.id)
    if (!placement) return []
    const { id, x, y, floor } = placement
    return [{ ...character, id, x, y, floor }]
  })

  return (
    <section className="map-page" aria-labelledby="map-heading">
      <Breadcrumbs
        items={[
          { label: t('adventures.heading'), to: paths.adventures() },
          { label: adventure.result.name, to: paths.adventure(adventureId) },
        ]}
      />
      <h2 id="map-heading">{map.result.name}</h2>
      <div className="map-layout">
        <MapCanvas
          ref={canvas}
          floor={floor}
          onFloorChange={setFloor}
          plan={plan}
          onEdit={(edit) => void applyPlanEdit(db, { adventureId, mapId }, edit)}
          tokens={tokens}
          onMoveToken={(id, to) => void movePlacement(db, id, to)}
          onNudgeToken={(id, by) => void nudgePlacement(db, id, by)}
          onRemoveToken={(id) => void removePlacement(db, id)}
          onChangeTokenFloor={(id, by) => void changePlacementFloor(db, id, by)}
        />
        <MapCharacters
          characters={characters}
          floor={floor}
          onDrop={(character, client) => {
            // Dropping anywhere but on the canvas cancels the drag.
            const at = canvas.current?.clientToMap(client)
            if (!at) return
            void placeOnMap(db, {
              adventureId,
              mapId,
              kind: character.kind,
              characterId: character.id,
              at,
              floor,
            })
          }}
          onRemove={(character) => void removeFromMap(db, mapId, character.id)}
        />
      </div>
    </section>
  )
}
