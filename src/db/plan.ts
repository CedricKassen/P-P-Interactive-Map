import type { AppDatabase } from './database'
import type { ConnectionDocType, Side, StairsDirection } from './schemas/connection'
import type { RoomDocType } from './schemas/room'

/**
 * The floor plan of a map: its rooms and what connects them (doors, hallways
 * and stairs). Everything here is measured in whole grid cells.
 */

export type Cell = { x: number; y: number }
export type CellRect = Cell & { width: number; height: number }

export type PlanItemKind = 'room' | 'door' | 'hallway' | 'stairs'

/** One change to a floor plan, as the map editor reports it. */
export type PlanEdit =
  | { type: 'createRoom'; floor: number; rect: CellRect }
  /** Moves and/or resizes a room. */
  | { type: 'setRoomRect'; id: string; rect: CellRect }
  /** Moves a room relative to where it is stored right now. */
  | { type: 'nudgeRoom'; id: string; by: Cell }
  /** Makes a room wider/taller (or, with negative numbers, smaller; never below one cell). */
  | { type: 'growRoom'; id: string; by: Cell }
  /** An empty name takes the name away. */
  | { type: 'renameRoom'; id: string; name: string }
  | { type: 'createDoor'; roomId: string; side: Side; offset: number }
  | {
      type: 'createHallway'
      roomId: string
      x: number
      y: number
      toRoomId: string
      toX: number
      toY: number
      horizontalFirst: boolean
    }
  | { type: 'createStairs'; roomId: string; x: number; y: number; direction: StairsDirection }
  | { type: 'delete'; kind: PlanItemKind; id: string }

/** Deletes a room together with its doors, hallways and stairs. Tokens stay where they stand. */
export async function deleteRoom(db: AppDatabase, roomId: string): Promise<void> {
  await db.transaction('rw', db.rooms, db.connections, async () => {
    await db.connections.where('roomId').equals(roomId).or('toRoomId').equals(roomId).delete()
    await db.rooms.delete(roomId)
  })
}

export async function applyPlanEdit(
  db: AppDatabase,
  map: { adventureId: string; mapId: string },
  edit: PlanEdit,
): Promise<void> {
  const base = () => ({ id: crypto.randomUUID(), ...map, createdAt: new Date().toISOString() })
  const modifyRoom = (id: string, change: (room: RoomDocType) => void) =>
    db.rooms.where('id').equals(id).modify(change)
  /** Adds a connection, unless a room it is to be attached to is gone by now. */
  const connect = (connection: ConnectionDocType, ...roomIds: string[]) =>
    db.transaction('rw', db.rooms, db.connections, async () => {
      const rooms = await db.rooms.bulkGet(roomIds)
      if (rooms.every((room) => room)) await db.connections.add(connection)
    })

  switch (edit.type) {
    case 'createRoom':
      // The next number after the highest of the map: numbers of deleted rooms are not reused
      // while a later room exists, so a note about "room 4" keeps meaning the same room.
      await db.transaction('rw', db.rooms, async () => {
        const rooms = await db.rooms.where('mapId').equals(map.mapId).toArray()
        const number = Math.max(0, ...rooms.map((room) => room.number)) + 1
        await db.rooms.add({ ...base(), floor: edit.floor, number, ...edit.rect })
      })
      break
    case 'setRoomRect': {
      const { x, y, width, height } = edit.rect
      await db.rooms.update(edit.id, { x, y, width, height })
      break
    }
    case 'nudgeRoom':
      await modifyRoom(edit.id, (room) => {
        room.x += edit.by.x
        room.y += edit.by.y
      })
      break
    case 'growRoom':
      await modifyRoom(edit.id, (room) => {
        room.width = Math.max(1, room.width + edit.by.x)
        room.height = Math.max(1, room.height + edit.by.y)
      })
      break
    case 'renameRoom':
      await modifyRoom(edit.id, (room) => {
        const name = edit.name.trim()
        if (name) room.name = name
        else delete room.name
      })
      break
    case 'createDoor': {
      const { roomId, side, offset } = edit
      await connect({ ...base(), kind: 'door', roomId, side, offset }, roomId)
      break
    }
    case 'createHallway': {
      const { roomId, x, y, toRoomId, toX, toY, horizontalFirst } = edit
      const ends = { roomId, x, y, toRoomId, toX, toY }
      await connect({ ...base(), kind: 'hallway', ...ends, horizontalFirst }, roomId, toRoomId)
      break
    }
    case 'createStairs': {
      const { roomId, x, y, direction } = edit
      await connect({ ...base(), kind: 'stairs', roomId, x, y, direction }, roomId)
      break
    }
    case 'delete':
      if (edit.kind === 'room') await deleteRoom(db, edit.id)
      else await db.connections.delete(edit.id)
      break
  }
}
