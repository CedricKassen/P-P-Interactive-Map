import { allTables, type AppDatabase } from './database'
import { GRID_SIZE, placementId } from './placements'
import type { ConnectionDocType } from './schemas/connection'

/** The words of the sample adventure, which come from the translations. */
export type SampleNames = {
  adventure: string
  map: string
  players: [string, string, string]
  enemyType: string
  /** Names the enemy with the given number. */
  enemy: (number: number) => string
  group: string
  rooms: [string, string, string, string]
}

/**
 * Adds a small adventure to look around in: a two-floor map with a few rooms,
 * three players and a group of enemies, some of them already on the map.
 * It is ordinary data: it can be changed and deleted like any other.
 * @returns the ids of the adventure and its map.
 */
export async function createSampleAdventure(db: AppDatabase, names: SampleNames) {
  const adventureId = crypto.randomUUID()
  const mapId = crypto.randomUUID()
  // Later records get later times, which is what lists are sorted by.
  let tick = Date.now()
  const base = () => ({
    id: crypto.randomUUID(),
    adventureId,
    createdAt: new Date(tick++).toISOString(),
  })
  const onMap = () => ({ ...base(), mapId })

  await db.transaction('rw', allTables(db), async () => {
    await db.adventures.add({ ...base(), id: adventureId, name: names.adventure })
    await db.maps.add({ ...base(), id: mapId, name: names.map })

    const rects = [
      { floor: 0, x: 1, y: 1, width: 4, height: 3 },
      { floor: 0, x: 8, y: 1, width: 4, height: 4 },
      { floor: 0, x: 2, y: 7, width: 5, height: 2 },
      { floor: -1, x: 8, y: 2, width: 5, height: 4 },
    ]
    const rooms = rects.map((rect, index) => ({
      ...onMap(),
      ...rect,
      number: index + 1,
      name: names.rooms[index],
    }))
    await db.rooms.bulkAdd(rooms)
    const [entrance, guard, store] = rooms as [
      (typeof rooms)[0],
      (typeof rooms)[0],
      (typeof rooms)[0],
    ]
    const connections: ConnectionDocType[] = [
      { ...onMap(), kind: 'door', roomId: entrance.id, side: 'west', offset: 1 },
      {
        ...onMap(),
        kind: 'hallway',
        roomId: entrance.id,
        x: 3,
        y: 1,
        toRoomId: guard.id,
        toX: 0,
        toY: 1,
        horizontalFirst: true,
      },
      {
        ...onMap(),
        kind: 'hallway',
        roomId: entrance.id,
        x: 2,
        y: 2,
        toRoomId: store.id,
        toX: 1,
        toY: 0,
        horizontalFirst: false,
      },
      { ...onMap(), kind: 'stairs', roomId: guard.id, x: 3, y: 3, direction: 'down' },
    ]
    await db.connections.bulkAdd(connections)

    const colors = ['#3b82f6', '#22c55e', '#a855f7']
    const players = names.players.map((name, index) => ({
      ...base(),
      name,
      color: colors[index]!,
      hp: [28, 34, 22][index]!,
    }))
    await db.players.bulkAdd(players)

    const types = await db.catalogue.where('kind').equals('enemy').toArray()
    let type = types.find((entry) => entry.name === names.enemyType)
    if (!type) {
      type = { ...base(), kind: 'enemy' as const, name: names.enemyType }
      const { id, kind, name, createdAt } = type
      await db.catalogue.add({ id, kind, name, createdAt })
    }
    const group = { ...base(), name: names.group }
    await db.enemyGroups.add(group)
    const enemies = [1, 2, 3].map((number) => ({
      ...base(),
      name: names.enemy(number),
      color: '#ef4444',
      typeId: type.id,
      groupId: group.id,
      hp: 7,
      attack: 4,
      initiativeBonus: 2,
    }))
    await db.enemies.bulkAdd(enemies)

    // In cells; tokens are stored in map coordinates and stand where they like.
    const stand = (kind: 'player' | 'enemy', characterId: string, x: number, y: number) => ({
      id: placementId(mapId, characterId),
      adventureId,
      mapId,
      kind,
      characterId,
      x: x * GRID_SIZE,
      y: y * GRID_SIZE,
      floor: 0,
      createdAt: new Date(tick++).toISOString(),
    })
    await db.placements.bulkAdd([
      stand('player', players[0]!.id, 2, 2.5),
      stand('player', players[1]!.id, 3, 3.2),
      stand('enemy', enemies[0]!.id, 9.5, 2.5),
      stand('enemy', enemies[1]!.id, 10.6, 3.4),
    ])
  })
  return { adventureId, mapId }
}
